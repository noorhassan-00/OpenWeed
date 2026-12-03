
from pathlib import Path
from dotenv import dotenv_values

BASE_DIR = Path(__file__).resolve().parent

env = dotenv_values(
    BASE_DIR / ".env",
    interpolate=False
)

DB_CONFIG = {
    "host": env.get("DB_HOST", "127.0.0.1"),
    "port": int(env.get("DB_PORT", "3306")),
    "database": env.get("DB_NAME", "openweed_db"),
    "user": env.get("DB_USER", "openweed_app"),
    "password": env.get("DB_PASSWORD"),
    "charset": "utf8mb4",
    "connection_timeout": 5,
    "autocommit": False,
    "time_zone": "+05:00"
}

if not DB_CONFIG["password"]:
    raise RuntimeError(
        "Database password is missing from backend/.env"
    )
