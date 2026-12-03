
import asyncio
import logging
import mysql.connector

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from database import get_connection

from land import router as land_router
from seasons import router as seasons_router
from leases import router as leases_router
from land_admin import router as land_admin_router
from land_recovery import router as land_recovery_router
from detection_history import router as detection_router
from operations import router as operations_router
from business import router as business_router
from financial_reports import router as financial_router
from planning import router as planning_router
from corrections import router as corrections_router

from account import (
    router as account_router,
    current_session,
    FRONTEND_ORIGIN
)


logger = logging.getLogger("openweed")

app = FastAPI(
    title="OpenWeed Management API",
    version="1.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)

write_lock = asyncio.Lock()

PUBLIC_PATHS = {
    "/",
    "/api/health",
    "/api/auth/session",
    "/api/auth/login"
}


@app.middleware("http")
async def protect_management(request: Request, call_next):
    if request.method == "OPTIONS":
        return await call_next(request)

    origin = request.headers.get("origin")

    if origin and origin != FRONTEND_ORIGIN:
        return JSONResponse(
            status_code=403,
            content={"detail": "Untrusted request origin."}
        )

    write = request.method in (
        "POST", "PUT", "PATCH", "DELETE"
    )

    if write and origin != FRONTEND_ORIGIN:
        return JSONResponse(
            status_code=403,
            content={"detail": "Invalid write request origin."}
        )

    if write:
        async with write_lock:
            if (
                request.url.path not in PUBLIC_PATHS
                and current_session(request) is None
            ):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Authentication required."}
                )

            response = await call_next(request)

    else:
        if (
            request.url.path not in PUBLIC_PATHS
            and current_session(request) is None
        ):
            return JSONResponse(
                status_code=401,
                content={"detail": "Authentication required."}
            )

        response = await call_next(request)

    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"

    return response


app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1"]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"]
)

for router in [
    land_router,
    seasons_router,
    leases_router,
    land_admin_router,
    land_recovery_router,
    detection_router,
    operations_router,
    business_router,
    financial_router,
    planning_router,
    account_router,
    corrections_router
]:
    app.include_router(router)


@app.get("/")
def root():
    return {
        "application": "OpenWeed Management API",
        "version": "1.0.0",
        "status": "running"
    }


@app.get("/api/health")
def health_check():
    connection = None
    cursor = None

    try:
        connection = get_connection()
        cursor = connection.cursor()

        cursor.execute("SELECT 1")
        cursor.fetchone()

        return {
            "backend": "online",
            "database": "connected"
        }

    except mysql.connector.Error as error:
        logger.warning("Database error: %s", error.errno)
        raise HTTPException(
            503, "Database unavailable"
        )

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


@app.get("/api/crops")
def get_crops():
    connection = None
    cursor = None

    try:
        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        cursor.execute("""
            SELECT crop_id, crop_name, scientific_name
            FROM crops
            WHERE is_active = TRUE
            ORDER BY crop_name
        """)

        crops = cursor.fetchall()

        return {
            "total": len(crops),
            "crops": crops
        }

    except mysql.connector.Error as error:
        logger.warning("Crop query error: %s", error.errno)
        raise HTTPException(
            503, "Unable to retrieve crops"
        )

    finally:
        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()
