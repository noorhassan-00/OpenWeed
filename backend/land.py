
from contextlib import contextmanager
from decimal import Decimal
from typing import Literal
import logging

import mysql.connector

from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel, Field, ConfigDict

from database import get_connection

router = APIRouter(prefix="/api", tags=["Land Management"])
logger = logging.getLogger("openweed")


class FarmCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    farm_name: str = Field(min_length=1, max_length=150)
    village: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=100)
    province: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=5000)


class PlotCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    farm_id: int = Field(gt=0)
    plot_name: str = Field(min_length=1, max_length=150)

    area_acres: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=6
    )

    ownership_type: Literal["owned", "leased"] = "owned"

    soil_type: str | None = Field(default=None, max_length=100)
    irrigation_type: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=5000)


def require_json(request: Request):

    content_type = request.headers.get(
        "content-type", ""
    ).split(";")[0].strip().lower()

    if content_type != "application/json":
        raise HTTPException(
            status_code=415,
            detail="JSON request required."
        )


@contextmanager
def database_session():

    connection = None
    cursor = None

    try:

        connection = get_connection()
        cursor = connection.cursor(dictionary=True)

        yield cursor

        connection.commit()

    except mysql.connector.Error as error:

        if connection:
            connection.rollback()

        logger.warning(
            "Land database error: %s",
            error.errno
        )

        if error.errno == 1062:
            raise HTTPException(
                status_code=409,
                detail="A record with these details already exists."
            )

        raise HTTPException(
            status_code=503,
            detail="Unable to complete database operation."
        )

    except Exception:

        if connection:
            connection.rollback()

        raise

    finally:

        if cursor is not None:
            cursor.close()

        if connection is not None:
            connection.close()


def get_local_user(cursor):

    cursor.execute("""
        SELECT user_id
        FROM users
        WHERE is_active = TRUE
        ORDER BY user_id
        LIMIT 2
    """)

    users = cursor.fetchall()

    if len(users) != 1:
        raise HTTPException(
            status_code=409,
            detail="Exactly one active local profile is required."
        )

    return users[0]["user_id"]


@router.get("/farms")
def get_farms():

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT
                f.farm_id,
                f.farm_name,
                f.village,
                f.district,
                f.province,
                f.notes,
                COUNT(p.plot_id) AS total_plots,
                COALESCE(SUM(p.area_acres), 0) AS total_acres
            FROM farms f
            LEFT JOIN plots p
                ON p.farm_id = f.farm_id
                AND p.is_active = TRUE
            WHERE f.user_id = %s
                AND f.is_active = TRUE
            GROUP BY
                f.farm_id,
                f.farm_name,
                f.village,
                f.district,
                f.province,
                f.notes
            ORDER BY f.farm_name
        """, (user_id,))

        farms = cursor.fetchall()

        return {
            "total": len(farms),
            "farms": farms
        }


@router.post(
    "/farms",
    status_code=201,
    dependencies=[Depends(require_json)]
)
def create_farm(farm: FarmCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            INSERT INTO farms (
                user_id,
                farm_name,
                village,
                district,
                province,
                notes
            )
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            user_id,
            farm.farm_name,
            farm.village,
            farm.district,
            farm.province,
            farm.notes
        ))

        return {
            "message": "Farm created successfully.",
            "farm_id": cursor.lastrowid
        }


@router.get("/plots")
def get_plots(farm_id: int | None = None):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        query = """
            SELECT
                p.plot_id,
                p.farm_id,
                f.farm_name,
                p.plot_name,
                p.area_acres,
                p.ownership_type,
                p.soil_type,
                p.irrigation_type,
                p.notes
            FROM plots p
            INNER JOIN farms f
                ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
                AND f.is_active = TRUE
                AND p.is_active = TRUE
        """

        parameters = [user_id]

        if farm_id is not None:

            query += " AND p.farm_id = %s"
            parameters.append(farm_id)

        query += " ORDER BY f.farm_name, p.plot_name"

        cursor.execute(query, tuple(parameters))

        plots = cursor.fetchall()

        return {
            "total": len(plots),
            "plots": plots
        }


@router.post(
    "/plots",
    status_code=201,
    dependencies=[Depends(require_json)]
)
def create_plot(plot: PlotCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT farm_id
            FROM farms
            WHERE farm_id = %s
                AND user_id = %s
                AND is_active = TRUE
            FOR UPDATE
        """, (plot.farm_id, user_id))

        if cursor.fetchone() is None:
            raise HTTPException(
                status_code=404,
                detail="Farm not found."
            )

        cursor.execute("""
            INSERT INTO plots (
                farm_id,
                plot_name,
                area_acres,
                ownership_type,
                soil_type,
                irrigation_type,
                notes
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (
            plot.farm_id,
            plot.plot_name,
            plot.area_acres,
            plot.ownership_type,
            plot.soil_type,
            plot.irrigation_type,
            plot.notes
        ))

        return {
            "message": "Plot created successfully.",
            "plot_id": cursor.lastrowid
        }
