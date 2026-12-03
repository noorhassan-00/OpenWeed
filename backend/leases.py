
from datetime import date
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, ConfigDict, Field, model_validator

from land import (
    database_session,
    get_local_user,
    require_json
)

router = APIRouter(
    prefix="/api",
    tags=["Lease Management"]
)


class LeaseCreate(BaseModel):

    model_config = ConfigDict(
        str_strip_whitespace=True,
        extra="forbid"
    )

    plot_id: int = Field(gt=0)

    landlord_name: str = Field(
        min_length=1,
        max_length=150
    )

    landlord_phone: str | None = Field(
        default=None,
        max_length=30
    )

    start_date: date
    end_date: date

    lease_amount: Decimal = Field(
        ge=0,
        max_digits=15,
        decimal_places=2
    )

    payment_due_date: date | None = None

    notes: str | None = Field(
        default=None,
        max_length=5000
    )

    @model_validator(mode="after")
    def validate_dates(self):

        if self.end_date < self.start_date:

            raise ValueError(
                "Lease end date cannot precede the start date."
            )

        return self


@router.get("/leases")
def get_leases(plot_id: int | None = None):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        query = """
            SELECT
                l.lease_id,
                l.plot_id,
                p.plot_name,
                f.farm_id,
                f.farm_name,
                l.landlord_name,
                l.landlord_phone,
                l.start_date,
                l.end_date,
                l.lease_amount,
                l.payment_due_date,
                l.notes,

                CASE
                    WHEN CURRENT_DATE < l.start_date
                        THEN 'upcoming'
                    WHEN CURRENT_DATE > l.end_date
                        THEN 'expired'
                    ELSE 'active'
                END AS lease_status,

                DATEDIFF(
                    l.end_date,
                    CURRENT_DATE
                ) AS days_remaining

            FROM leases l

            INNER JOIN plots p
                ON p.plot_id = l.plot_id

            INNER JOIN farms f
                ON f.farm_id = p.farm_id

            WHERE f.user_id = %s
        """

        parameters = [user_id]

        if plot_id is not None:

            query += " AND l.plot_id = %s"
            parameters.append(plot_id)

        query += """
            ORDER BY
                l.start_date DESC,
                l.lease_id DESC
        """

        cursor.execute(
            query,
            tuple(parameters)
        )

        leases = cursor.fetchall()

        return {
            "total": len(leases),
            "leases": leases
        }


@router.post(
    "/leases",
    status_code=201,
    dependencies=[Depends(require_json)]
)
def create_lease(lease: LeaseCreate):

    with database_session() as cursor:

        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT
                p.plot_id,
                p.ownership_type

            FROM plots p

            INNER JOIN farms f
                ON f.farm_id = p.farm_id

            WHERE p.plot_id = %s
                AND f.user_id = %s
                AND p.is_active = TRUE
                AND f.is_active = TRUE

            FOR UPDATE
        """, (
            lease.plot_id,
            user_id
        ))

        plot = cursor.fetchone()

        if not plot:

            raise HTTPException(
                status_code=404,
                detail="Agricultural plot not found."
            )

        if plot["ownership_type"] != "leased":

            raise HTTPException(
                status_code=409,
                detail="Lease agreements require leased land."
            )

        # Prevent overlapping agreements.

        cursor.execute("""
            SELECT lease_id

            FROM leases

            WHERE plot_id = %s
                AND start_date <= %s
                AND end_date >= %s

            LIMIT 1

            FOR UPDATE
        """, (
            lease.plot_id,
            lease.end_date,
            lease.start_date
        ))

        if cursor.fetchone():

            raise HTTPException(
                status_code=409,
                detail=(
                    "A lease agreement already exists "
                    "during the selected period."
                )
            )

        cursor.execute("""
            INSERT INTO leases (
                plot_id,
                landlord_name,
                landlord_phone,
                start_date,
                end_date,
                lease_amount,
                payment_due_date,
                notes
            )

            VALUES (
                %s, %s, %s, %s,
                %s, %s, %s, %s
            )
        """, (
            lease.plot_id,
            lease.landlord_name,
            lease.landlord_phone,
            lease.start_date,
            lease.end_date,
            lease.lease_amount,
            lease.payment_due_date,
            lease.notes
        ))

        return {
            "message": "Lease agreement registered successfully.",
            "lease_id": cursor.lastrowid
        }
