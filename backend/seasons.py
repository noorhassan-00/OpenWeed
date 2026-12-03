
from datetime import date
from decimal import Decimal
from typing import Literal
from zoneinfo import ZoneInfo
from datetime import datetime

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, ConfigDict, Field, model_validator

from land import (
    database_session,
    get_local_user,
    require_json
)

router = APIRouter(
    prefix="/api",
    tags=["Crop Seasons"]
)


def today():
    return datetime.now(
        ZoneInfo("Asia/Karachi")
    ).date()


class SeasonCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    plot_id: int = Field(gt=0)
    crop_id: int = Field(gt=0)

    season_name: str = Field(
        min_length=1,
        max_length=100
    )

    cultivated_area_acres: Decimal = Field(
        gt=0,
        max_digits=12,
        decimal_places=6
    )

    sowing_date: date
    expected_harvest_date: date

    status: Literal["planned", "growing"] = "planned"

    notes: str | None = Field(
        default=None,
        max_length=5000
    )

    @model_validator(mode="after")
    def validate_dates(self):

        if self.expected_harvest_date < self.sowing_date:
            raise ValueError(
                "Expected harvest cannot precede sowing."
            )

        if (
            self.status == "growing"
            and self.sowing_date > today()
        ):
            raise ValueError(
                "A growing season cannot have a future sowing date."
            )

        return self


class SeasonStatus(BaseModel):

    model_config = ConfigDict(extra="forbid")

    status: Literal[
        "growing",
        "harvested",
        "cancelled"
    ]

    actual_harvest_date: date | None = None


def lock_plot(cursor, plot_id, user_id):

    cursor.execute("""
        SELECT p.plot_id, p.area_acres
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
            detail="Agricultural plot not found."
        )

    return plot


def check_area(
    cursor,
    plot,
    area,
    start,
    end,
    exclude_season=None
):

    if area > plot["area_acres"]:

        raise HTTPException(
            status_code=409,
            detail="Cultivated area exceeds total plot area."
        )

    cursor.execute("""
        SELECT
            season_id,
            cultivated_area_acres,
            sowing_date,
            expected_harvest_date,
            actual_harvest_date,
            status
        FROM crop_seasons
        WHERE plot_id = %s
            AND status != 'cancelled'
        FOR UPDATE
    """, (plot["plot_id"],))

    existing = cursor.fetchall()

    events = {}

    def add_event(day, change):
        events[day] = events.get(
            day, Decimal("0")
        ) + change

    # Dates are inclusive. End + 1 releases the area.
    add_event(start.toordinal(), area)
    add_event(end.toordinal() + 1, -area)

    for season in existing:

        if season["season_id"] == exclude_season:
            continue

        old_start = season["sowing_date"] or date.min

        if season["status"] == "harvested":
            old_end = (
                season["actual_harvest_date"]
                or season["expected_harvest_date"]
                or date.max
            )
        else:
            old_end = (
                season["expected_harvest_date"]
                or date.max
            )

            if (
                season["status"] == "growing"
                and old_end < today()
            ):
                old_end = date.max

        overlap_start = max(start, old_start)
        overlap_end = min(end, old_end)

        if overlap_start > overlap_end:
            continue

        old_area = season["cultivated_area_acres"]

        add_event(
            overlap_start.toordinal(),
            old_area
        )

        add_event(
            overlap_end.toordinal() + 1,
            -old_area
        )

    allocated = Decimal("0")

    for day in sorted(events):

        allocated += events[day]

        if allocated > plot["area_acres"]:

            raise HTTPException(
                status_code=409,
                detail=(
                    "Overlapping crop seasons exceed "
                    "the available plot area."
                )
            )


@router.get("/seasons")
def get_seasons(plot_id: int | None = None):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        query = """
            SELECT
                cs.season_id,
                cs.plot_id,
                p.plot_name,
                f.farm_id,
                f.farm_name,
                cs.crop_id,
                c.crop_name,
                cs.season_name,
                cs.cultivated_area_acres,
                cs.sowing_date,
                cs.expected_harvest_date,
                cs.actual_harvest_date,
                cs.status,
                cs.notes
            FROM crop_seasons cs
            INNER JOIN plots p
                ON p.plot_id = cs.plot_id
            INNER JOIN farms f
                ON f.farm_id = p.farm_id
            INNER JOIN crops c
                ON c.crop_id = cs.crop_id
            WHERE f.user_id = %s
        """

        parameters = [user_id]

        if plot_id is not None:

            query += " AND cs.plot_id = %s"
            parameters.append(plot_id)

        query += """
            ORDER BY cs.sowing_date DESC,
                     cs.season_id DESC
        """

        cursor.execute(
            query,
            tuple(parameters)
        )

        seasons = cursor.fetchall()

        return {
            "total": len(seasons),
            "seasons": seasons
        }


@router.post(
    "/seasons",
    status_code=201,
    dependencies=[Depends(require_json)]
)
def create_season(season: SeasonCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        plot = lock_plot(
            cursor,
            season.plot_id,
            user_id
        )

        cursor.execute("""
            SELECT crop_id
            FROM crops
            WHERE crop_id = %s
                AND is_active = TRUE
        """, (season.crop_id,))

        if not cursor.fetchone():

            raise HTTPException(
                status_code=404,
                detail="Crop not found."
            )

        end = season.expected_harvest_date

        if (
            season.status == "growing"
            and end < today()
        ):
            end = date.max

        check_area(
            cursor,
            plot,
            season.cultivated_area_acres,
            season.sowing_date,
            end
        )

        cursor.execute("""
            INSERT INTO crop_seasons (
                plot_id,
                crop_id,
                season_name,
                cultivated_area_acres,
                sowing_date,
                expected_harvest_date,
                status,
                notes
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            season.plot_id,
            season.crop_id,
            season.season_name,
            season.cultivated_area_acres,
            season.sowing_date,
            season.expected_harvest_date,
            season.status,
            season.notes
        ))

        return {
            "message": "Crop season registered successfully.",
            "season_id": cursor.lastrowid
        }


@router.post(
    "/seasons/{season_id}/status",
    dependencies=[Depends(require_json)]
)
def update_season_status(
    season_id: int,
    update: SeasonStatus
):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT cs.plot_id
            FROM crop_seasons cs
            INNER JOIN plots p
                ON p.plot_id = cs.plot_id
            INNER JOIN farms f
                ON f.farm_id = p.farm_id
            WHERE cs.season_id = %s
                AND f.user_id = %s
        """, (season_id, user_id))

        record = cursor.fetchone()

        if not record:

            raise HTTPException(
                status_code=404,
                detail="Crop season not found."
            )

        plot = lock_plot(
            cursor,
            record["plot_id"],
            user_id
        )

        cursor.execute("""
            SELECT *
            FROM crop_seasons
            WHERE season_id = %s
            FOR UPDATE
        """, (season_id,))

        season = cursor.fetchone()

        transitions = {
            "planned": ["growing", "cancelled"],
            "growing": ["harvested", "cancelled"],
            "harvested": [],
            "cancelled": []
        }

        if update.status not in transitions[season["status"]]:

            raise HTTPException(
                status_code=409,
                detail="Invalid crop season status change."
            )

        harvest_date = update.actual_harvest_date

        if update.status == "harvested":

            if not harvest_date:

                raise HTTPException(
                    status_code=422,
                    detail="Actual harvest date is required."
                )

            if (
                harvest_date < season["sowing_date"]
                or harvest_date > today()
            ):

                raise HTTPException(
                    status_code=422,
                    detail="Invalid actual harvest date."
                )

            # An extended growing period must also fit.
            check_area(
                cursor,
                plot,
                season["cultivated_area_acres"],
                season["sowing_date"],
                harvest_date,
                exclude_season=season_id
            )

        elif harvest_date is not None:

            raise HTTPException(
                status_code=422,
                detail="Harvest date is only allowed for harvested seasons."
            )

        if update.status == "growing":

            if season["sowing_date"] > today():

                raise HTTPException(
                    status_code=422,
                    detail="The sowing date has not arrived."
                )

            end = season["expected_harvest_date"]

            if end < today():
                end = date.max

            check_area(
                cursor,
                plot,
                season["cultivated_area_acres"],
                season["sowing_date"],
                end,
                exclude_season=season_id
            )

        cursor.execute("""
            UPDATE crop_seasons
            SET status = %s,
                actual_harvest_date = %s
            WHERE season_id = %s
        """, (
            update.status,
            harvest_date,
            season_id
        ))

        return {
            "message": "Crop season status updated.",
            "season_id": season_id,
            "status": update.status
        }
