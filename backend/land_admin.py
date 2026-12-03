
from fastapi import APIRouter, HTTPException, Depends

from land import (
    FarmCreate,
    PlotCreate,
    database_session,
    get_local_user,
    require_json
)

router = APIRouter(
    prefix="/api",
    tags=["Land Administration"]
)


def lock_farm(cursor, farm_id, user_id):

    cursor.execute("""
        SELECT farm_id
        FROM farms
        WHERE farm_id = %s
            AND user_id = %s
            AND is_active = TRUE
        FOR UPDATE
    """, (farm_id, user_id))

    if not cursor.fetchone():

        raise HTTPException(
            status_code=404,
            detail="Active farm not found."
        )


def lock_plot(cursor, plot_id, user_id):

    cursor.execute("""
        SELECT
            p.plot_id,
            p.farm_id,
            p.area_acres,
            p.ownership_type
        FROM plots p
        INNER JOIN farms f
            ON f.farm_id = p.farm_id
        WHERE p.plot_id = %s
            AND f.user_id = %s
            AND p.is_active = TRUE
            AND f.is_active = TRUE
        FOR UPDATE
    """, (plot_id, user_id))

    plot = cursor.fetchone()

    if not plot:

        raise HTTPException(
            status_code=404,
            detail="Active agricultural plot not found."
        )

    return plot


@router.post(
    "/farms/{farm_id}/update",
    dependencies=[Depends(require_json)]
)
def update_farm(farm_id: int, farm: FarmCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        lock_farm(cursor, farm_id, user_id)

        cursor.execute("""
            UPDATE farms
            SET
                farm_name = %s,
                village = %s,
                district = %s,
                province = %s,
                notes = %s
            WHERE farm_id = %s
        """, (
            farm.farm_name,
            farm.village,
            farm.district,
            farm.province,
            farm.notes,
            farm_id
        ))

        return {
            "message": "Farm updated successfully.",
            "farm_id": farm_id
        }


@router.post(
    "/plots/{plot_id}/update",
    dependencies=[Depends(require_json)]
)
def update_plot(plot_id: int, plot: PlotCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        existing = lock_plot(
            cursor, plot_id, user_id
        )

        if plot.farm_id != existing["farm_id"]:

            raise HTTPException(
                status_code=409,
                detail="Moving plots between farms is not supported."
            )

        if plot.area_acres < existing["area_acres"]:

            cursor.execute("""
                SELECT season_id
                FROM crop_seasons
                WHERE plot_id = %s
                    AND status != 'cancelled'
                LIMIT 1
                FOR UPDATE
            """, (plot_id,))

            if cursor.fetchone():

                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Plot area cannot be reduced "
                        "while crop history exists."
                    )
                )

        if (
            plot.ownership_type
            != existing["ownership_type"]
        ):

            cursor.execute("""
                SELECT lease_id
                FROM leases
                WHERE plot_id = %s
                LIMIT 1
                FOR UPDATE
            """, (plot_id,))

            if cursor.fetchone():

                raise HTTPException(
                    status_code=409,
                    detail=(
                        "Ownership cannot be changed "
                        "while lease history exists."
                    )
                )

        cursor.execute("""
            UPDATE plots
            SET
                plot_name = %s,
                area_acres = %s,
                ownership_type = %s,
                soil_type = %s,
                irrigation_type = %s,
                notes = %s
            WHERE plot_id = %s
        """, (
            plot.plot_name,
            plot.area_acres,
            plot.ownership_type,
            plot.soil_type,
            plot.irrigation_type,
            plot.notes,
            plot_id
        ))

        return {
            "message": "Plot updated successfully.",
            "plot_id": plot_id
        }


@router.post(
    "/plots/{plot_id}/archive",
    dependencies=[Depends(require_json)]
)
def archive_plot(plot_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        lock_plot(cursor, plot_id, user_id)

        cursor.execute("""
            SELECT season_id
            FROM crop_seasons
            WHERE plot_id = %s
                AND status IN ('planned', 'growing')
            LIMIT 1
            FOR UPDATE
        """, (plot_id,))

        if cursor.fetchone():

            raise HTTPException(
                status_code=409,
                detail=(
                    "Complete or cancel unfinished "
                    "crop seasons before archiving."
                )
            )

        cursor.execute("""
            SELECT lease_id
            FROM leases
            WHERE plot_id = %s
                AND end_date >= CURRENT_DATE
            LIMIT 1
            FOR UPDATE
        """, (plot_id,))

        if cursor.fetchone():

            raise HTTPException(
                status_code=409,
                detail=(
                    "A current or upcoming lease "
                    "prevents archiving."
                )
            )

        cursor.execute("""
            UPDATE plots
            SET is_active = FALSE
            WHERE plot_id = %s
        """, (plot_id,))

        return {
            "message": "Plot archived successfully.",
            "plot_id": plot_id
        }


@router.post(
    "/farms/{farm_id}/archive",
    dependencies=[Depends(require_json)]
)
def archive_farm(farm_id: int):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        lock_farm(cursor, farm_id, user_id)

        cursor.execute("""
            SELECT plot_id
            FROM plots
            WHERE farm_id = %s
                AND is_active = TRUE
            LIMIT 1
            FOR UPDATE
        """, (farm_id,))

        if cursor.fetchone():

            raise HTTPException(
                status_code=409,
                detail=(
                    "Archive all active agricultural "
                    "plots before archiving this farm."
                )
            )

        cursor.execute("""
            UPDATE farms
            SET is_active = FALSE
            WHERE farm_id = %s
        """, (farm_id,))

        return {
            "message": "Farm archived successfully.",
            "farm_id": farm_id
        }
