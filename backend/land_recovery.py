
import mysql.connector

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, ConfigDict, Field

from land import (
    database_session,
    get_local_user,
    require_json
)

router = APIRouter(prefix="/api", tags=["Land Recovery"])

RECORDS = {
    "farms": (
        "farms", "farm_id",
        """SELECT farm_id, is_active
           FROM farms
           WHERE farm_id = %s AND user_id = %s
           FOR UPDATE"""
    ),
    "plots": (
        "plots", "plot_id",
        """SELECT p.plot_id, p.is_active,
                  f.is_active AS farm_active
           FROM plots p
           JOIN farms f ON f.farm_id = p.farm_id
           WHERE p.plot_id = %s AND f.user_id = %s
           FOR UPDATE"""
    ),
    "seasons": (
        "crop_seasons", "season_id",
        """SELECT cs.season_id, cs.status
           FROM crop_seasons cs
           JOIN plots p ON p.plot_id = cs.plot_id
           JOIN farms f ON f.farm_id = p.farm_id
           WHERE cs.season_id = %s AND f.user_id = %s
           FOR UPDATE"""
    ),
    "leases": (
        "leases", "lease_id",
        """SELECT l.lease_id, p.farm_id, p.plot_id
           FROM leases l
           JOIN plots p ON p.plot_id = l.plot_id
           JOIN farms f ON f.farm_id = p.farm_id
           WHERE l.lease_id = %s AND f.user_id = %s
           FOR UPDATE"""
    )
}

DEPENDENCIES = {
    "farms": [
        ("plots", "farm_id"),
        ("expenses", "farm_id"),
        ("inventory_items", "farm_id"),
        ("sales", "farm_id"),
        ("loans", "farm_id"),
        ("payments", "farm_id"),
        ("tasks", "farm_id")
    ],
    "plots": [
        ("crop_seasons", "plot_id"),
        ("leases", "plot_id"),
        ("expenses", "plot_id"),
        ("sale_items", "plot_id"),
        ("scan_sessions", "plot_id"),
        ("stock_movements", "plot_id"),
        ("treatments", "plot_id"),
        ("tasks", "plot_id")
    ],
    "seasons": [
        ("expenses", "season_id"),
        ("sale_items", "season_id"),
        ("scan_sessions", "season_id"),
        ("stock_movements", "season_id"),
        ("treatments", "season_id"),
        ("tasks", "season_id")
    ],
    "leases": [
        ("tasks", "lease_id")
    ]
}


class CropCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    crop_name: str = Field(
        min_length=1, max_length=100
    )

    scientific_name: str | None = Field(
        default=None, max_length=150
    )


def find_record(cursor, kind, record_id, user_id):

    if kind not in RECORDS:

        raise HTTPException(
            404, "Unsupported record type."
        )

    table, column, query = RECORDS[kind]

    cursor.execute(query, (record_id, user_id))

    record = cursor.fetchone()

    if not record:

        raise HTTPException(404, "Record not found.")

    return table, column, record


def dependencies(cursor, kind, record_id, record):

    linked = []

    checks = [
        (table, column, record_id)
        for table, column in DEPENDENCIES[kind]
    ]

    # Lease payments may not yet have a direct foreign key.
    # Conservatively protect leases when financial records
    # exist in their parent farm.

    if kind == "leases":

        checks.extend([
            ("expenses", "farm_id", record["farm_id"]),
            ("payments", "farm_id", record["farm_id"]),
            ("loans", "farm_id", record["farm_id"])
        ])

    for table, column, value in checks:

        cursor.execute(
            f"""SELECT COUNT(*) AS total
                FROM `{table}`
                WHERE `{column}` = %s""",
            (value,)
        )

        total = cursor.fetchone()["total"]

        if total:

            linked.append({
                "table": table,
                "count": total
            })

    return linked


@router.post(
    "/crops",
    status_code=201,
    dependencies=[Depends(require_json)]
)
def create_crop(crop: CropCreate):

    with database_session() as cursor:

        get_local_user(cursor)

        cursor.execute("""
            INSERT INTO crops (
                crop_name, scientific_name
            )
            VALUES (%s, %s)
        """, (
            crop.crop_name,
            crop.scientific_name
        ))

        return {
            "message": "Crop registered successfully.",
            "crop_id": cursor.lastrowid
        }


@router.get("/land/archived")
def archived_records():

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT farm_id, farm_name, village,
                   district, province, notes
            FROM farms
            WHERE user_id = %s AND is_active = FALSE
            ORDER BY farm_name
        """, (user_id,))

        farms = cursor.fetchall()

        cursor.execute("""
            SELECT p.plot_id, p.plot_name, p.farm_id,
                   p.area_acres, p.ownership_type,
                   p.soil_type, p.irrigation_type, p.notes,
                   f.farm_name, f.is_active AS farm_active
            FROM plots p
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s AND p.is_active = FALSE
            ORDER BY f.farm_name, p.plot_name
        """, (user_id,))

        plots = cursor.fetchall()

        return {
            "total": len(farms) + len(plots),
            "farms": farms,
            "plots": plots
        }


@router.post(
    "/farms/{farm_id}/restore",
    dependencies=[Depends(require_json)]
)
def restore_farm(farm_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        _, _, farm = find_record(
            cursor, "farms", farm_id, user_id
        )

        if farm["is_active"]:

            raise HTTPException(
                409, "Farm is already active."
            )

        cursor.execute("""
            UPDATE farms SET is_active = TRUE
            WHERE farm_id = %s
        """, (farm_id,))

        return {"message": "Farm restored."}


@router.post(
    "/plots/{plot_id}/restore",
    dependencies=[Depends(require_json)]
)
def restore_plot(plot_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        _, _, plot = find_record(
            cursor, "plots", plot_id, user_id
        )

        if plot["is_active"]:

            raise HTTPException(
                409, "Plot is already active."
            )

        if not plot["farm_active"]:

            raise HTTPException(
                409, "Restore the parent farm first."
            )

        cursor.execute("""
            UPDATE plots SET is_active = TRUE
            WHERE plot_id = %s
        """, (plot_id,))

        return {"message": "Plot restored."}


@router.get(
    "/land/{kind}/{record_id}/dependencies"
)
def check_dependencies(kind: str, record_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        _, _, record = find_record(
            cursor, kind, record_id, user_id
        )

        linked = dependencies(
            cursor, kind, record_id, record
        )

        protected = (
            kind == "seasons"
            and record["status"] in (
                "growing", "harvested"
            )
        )

        return {
            "can_delete": not linked and not protected,
            "protected_status": protected,
            "dependencies": linked
        }


@router.post(
    "/land/{kind}/{record_id}/delete",
    dependencies=[Depends(require_json)]
)
def delete_record(kind: str, record_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        table, column, record = find_record(
            cursor, kind, record_id, user_id
        )

        if (
            kind == "seasons"
            and record["status"] in (
                "growing", "harvested"
            )
        ):

            raise HTTPException(
                409, "This crop season is protected."
            )

        linked = dependencies(
            cursor, kind, record_id, record
        )

        if linked:

            raise HTTPException(
                409,
                detail={
                    "message": "Linked records prevent deletion.",
                    "dependencies": linked
                }
            )

        try:

            cursor.execute(
                f"DELETE FROM `{table}` WHERE `{column}` = %s",
                (record_id,)
            )

        except mysql.connector.Error as error:

            if error.errno == 1451:

                raise HTTPException(
                    409, "Database relationships prevent deletion."
                )

            raise

        return {"message": "Record permanently deleted."}
