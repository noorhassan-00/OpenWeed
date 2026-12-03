
import getpass
import hashlib
import secrets
import sys
import threading

from time import monotonic

from fastapi import (
    APIRouter, Depends, HTTPException, Request, Response
)
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal

from land import database_session, get_local_user, require_json

router = APIRouter(prefix="/api", tags=["Account and Settings"])

COOKIE = "openweed_session"
SESSION_LIFETIME = 8 * 60 * 60

sessions = {}
session_lock = threading.Lock()

failed_attempts = 0
blocked_until = 0.0

FRONTEND_ORIGIN = "http://127.0.0.1:8081"


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Model):
    password: str = Field(min_length=1, max_length=128)


class PasswordChange(Model):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class Profile(Model):
    full_name: str = Field(min_length=1, max_length=150)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=30)


class Preferences(Model):
    theme: Literal["light", "dark"]
    land_unit: Literal["acre", "kanal", "marla"]
    weight_unit: Literal["kg", "tonne"]
    weather_city: str | None = Field(None, max_length=100)
    notifications_enabled: bool


def password_hash(password):
    salt = secrets.token_bytes(16)

    digest = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=131072,
        r=8,
        p=1,
        maxmem=256 * 1024 * 1024,
        dklen=32
    )

    return "scrypt-v1$" + salt.hex() + "$" + digest.hex()


def verify_password(password, stored):
    if not stored:
        return False

    try:
        scheme, salt, expected = stored.split("$")

        if scheme != "scrypt-v1":
            return False

        digest = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt),
            n=131072,
            r=8,
            p=1,
            maxmem=256 * 1024 * 1024,
            dklen=32
        )

        return secrets.compare_digest(
            digest, bytes.fromhex(expected)
        )

    except (ValueError, TypeError):
        return False


def current_session(request):
    token = request.cookies.get(COOKIE)

    if not token:
        return None

    now = monotonic()

    with session_lock:
        expired = [
            key for key, record in sessions.items()
            if record["expires"] <= now
        ]

        for key in expired:
            sessions.pop(key, None)

        record = sessions.get(token)

        return record["user_id"] if record else None


def revoke_sessions():
    with session_lock:
        sessions.clear()


def create_session(response, user_id):
    token = secrets.token_urlsafe(32)

    with session_lock:
        # This local installation supports one signed-in session.
        sessions.clear()

        sessions[token] = {
            "user_id": user_id,
            "expires": monotonic() + SESSION_LIFETIME
        }

    response.set_cookie(
        key=COOKIE,
        value=token,
        httponly=True,
        samesite="strict",
        secure=False,
        max_age=SESSION_LIFETIME,
        path="/api"
    )


def user_record(cursor):
    user_id = get_local_user(cursor)

    cursor.execute("""
        SELECT user_id, full_name, email, phone, password_hash
        FROM users
        WHERE user_id = %s AND is_active = TRUE
    """, (user_id,))

    record = cursor.fetchone()

    if not record:
        raise HTTPException(404, "Local profile not found.")

    return record


@router.get("/auth/session")
def session_status(request: Request):
    return {
        "authenticated": current_session(request) is not None
    }


@router.post(
    "/auth/login",
    dependencies=[Depends(require_json)]
)
def login(data: Login, response: Response):
    global failed_attempts, blocked_until

    now = monotonic()

    if now < blocked_until:
        raise HTTPException(
            429, "Too many attempts. Try again in one minute."
        )

    with database_session() as cursor:
        user = user_record(cursor)

        if not user["password_hash"]:
            raise HTTPException(
                409,
                "Initialize the local account password from the terminal."
            )

        if not verify_password(
            data.password, user["password_hash"]
        ):
            failed_attempts += 1

            if failed_attempts >= 5:
                blocked_until = monotonic() + 60
                failed_attempts = 0

            raise HTTPException(401, "Incorrect password.")

        failed_attempts = 0
        blocked_until = 0

        create_session(response, user["user_id"])

        return {"authenticated": True}


@router.post(
    "/auth/logout",
    dependencies=[Depends(require_json)]
)
def logout(request: Request, response: Response):
    token = request.cookies.get(COOKIE)

    with session_lock:
        sessions.pop(token, None)

    response.delete_cookie(
        COOKIE,
        path="/api",
        httponly=True,
        samesite="strict"
    )

    return {"message": "Signed out."}


@router.get("/settings")
def get_settings():
    with database_session() as cursor:
        user = user_record(cursor)

        user.pop("password_hash", None)

        cursor.execute("""
            SELECT theme, land_unit, weight_unit,
                   weather_city, notifications_enabled,
                   currency, timezone
            FROM user_settings
            WHERE user_id = %s
        """, (user["user_id"],))

        preferences = cursor.fetchone()

        if not preferences:
            preferences = {
                "theme": "light",
                "land_unit": "acre",
                "weight_unit": "kg",
                "weather_city": None,
                "notifications_enabled": True,
                "currency": "PKR",
                "timezone": "Asia/Karachi"
            }

        return {
            "profile": user,
            "preferences": preferences
        }


@router.post(
    "/settings/profile",
    dependencies=[Depends(require_json)]
)
def update_profile(data: Profile):
    full_name = data.full_name.strip()
    email = (data.email or "").strip() or None
    phone = (data.phone or "").strip() or None

    if not full_name:
        raise HTTPException(422, "Full name is required.")

    if email and (
        email.count("@") != 1
        or any(c.isspace() for c in email)
        or not all(email.split("@"))
    ):
        raise HTTPException(422, "Invalid email address.")

    with database_session() as cursor:
        user_id = get_local_user(cursor)

        cursor.execute("""
            UPDATE users
            SET full_name = %s, email = %s, phone = %s
            WHERE user_id = %s
        """, (full_name, email, phone, user_id))

        return {"message": "Profile updated."}


@router.post(
    "/settings/preferences",
    dependencies=[Depends(require_json)]
)
def update_preferences(data: Preferences):
    city = (data.weather_city or "").strip() or None

    with database_session() as cursor:
        user_id = get_local_user(cursor)

        cursor.execute("""
            INSERT INTO user_settings (
                user_id, theme, land_unit,
                weight_unit, weather_city,
                notifications_enabled, language,
                currency, timezone
            )
            VALUES (%s,%s,%s,%s,%s,%s,
                    'en','PKR','Asia/Karachi')
            ON DUPLICATE KEY UPDATE
                theme = %s,
                land_unit = %s,
                weight_unit = %s,
                weather_city = %s,
                notifications_enabled = %s,
                language = 'en',
                currency = 'PKR',
                timezone = 'Asia/Karachi'
        """, (
            user_id,
            data.theme,
            data.land_unit,
            data.weight_unit,
            city,
            data.notifications_enabled,
            data.theme,
            data.land_unit,
            data.weight_unit,
            city,
            data.notifications_enabled
        ))

        return {"message": "Preferences updated."}


@router.post(
    "/settings/password",
    dependencies=[Depends(require_json)]
)
def change_password(data: PasswordChange, response: Response):
    global failed_attempts, blocked_until

    if monotonic() < blocked_until:
        raise HTTPException(
            429, "Too many attempts. Try again in one minute."
        )

    with database_session() as cursor:
        user = user_record(cursor)

        if not verify_password(
            data.current_password, user["password_hash"]
        ):
            failed_attempts += 1

            if failed_attempts >= 5:
                blocked_until = monotonic() + 60
                failed_attempts = 0

            raise HTTPException(403, "Incorrect current password.")

        failed_attempts = 0

        cursor.execute("""
            UPDATE users
            SET password_hash = %s
            WHERE user_id = %s
        """, (
            password_hash(data.new_password),
            user["user_id"]
        ))

    revoke_sessions()

    response.delete_cookie(
        COOKIE,
        path="/api",
        httponly=True,
        samesite="strict"
    )

    return {"message": "Password changed. Sign in again."}


def initialize_password(reset=False):
    # Run this command while the backend is stopped.
    with database_session() as cursor:
        user = user_record(cursor)

        if user["password_hash"] and not reset:
            print("Account password is already initialized.")
            return

        if reset:
            confirmation = input(
                "Reset the local account password? Type RESET: "
            )

            if confirmation != "RESET":
                print("Cancelled.")
                return

        print("Initialize the OpenWeed local account.")
        print("Password must contain at least 12 characters.")

        password = getpass.getpass("New password: ")
        confirmation = getpass.getpass("Confirm password: ")

        if password != confirmation:
            raise SystemExit("Passwords do not match.")

        if not 12 <= len(password) <= 128:
            raise SystemExit("Password must be 12–128 characters.")

        cursor.execute("""
            UPDATE users
            SET password_hash = %s
            WHERE user_id = %s
        """, (
            password_hash(password),
            user["user_id"]
        ))

    print("Account password configured successfully.")


if __name__ == "__main__":
    initialize_password(reset="--reset" in sys.argv)
