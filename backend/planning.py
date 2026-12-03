
import calendar
import json

from datetime import date, datetime, time, timedelta
from typing import Literal
from urllib.parse import urlencode
from urllib.request import urlopen
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import Field, model_validator

from land import database_session, get_local_user, require_json

from operations import (
    Model, writer, farm, location, one, rows, fail
)

router = APIRouter(prefix="/api", tags=["Planning and Weather"])


class Task(Model):
    token: UUID
    farm_id: int = Field(gt=0)
    plot_id: int | None = Field(None, gt=0)
    season_id: int | None = Field(None, gt=0)

    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(None, max_length=5000)

    task_type: Literal[
        "irrigation", "fertilization", "sowing",
        "crop_protection", "weed_treatment",
        "harvesting", "purchasing", "payment",
        "collection", "loan_repayment", "lease_renewal",
        "equipment_maintenance", "custom"
    ] = "custom"

    priority: Literal[
        "low", "medium", "high", "urgent"
    ] = "medium"

    due_date: date
    due_time: time | None = None
    reminder_at: datetime | None = None

    recurrence: Literal[
        "none", "daily", "weekly", "monthly", "yearly"
    ] = "none"

    recurrence_interval: int = Field(1, ge=1, le=365)
    recurrence_end_date: date | None = None

    notes: str | None = Field(None, max_length=5000)

    @model_validator(mode="after")
    def validate_schedule(self):
        if (
            self.recurrence_end_date
            and self.recurrence_end_date < self.due_date
        ):
            raise ValueError("Invalid recurrence end date.")

        if self.due_time and self.due_time.tzinfo:
            raise ValueError("Use local time.")

        if self.reminder_at:
            if self.reminder_at.tzinfo:
                raise ValueError("Use local Karachi time.")

            deadline = datetime.combine(
                self.due_date,
                self.due_time or time(23, 59, 59)
            )

            if self.reminder_at > deadline:
                raise ValueError("Reminder cannot follow deadline.")

        return self


class TaskStatus(Model):
    status: Literal[
        "pending", "in_progress", "completed", "cancelled"
    ]


def task_values(data):
    return (
        data.farm_id, data.plot_id, data.season_id,
        data.title, data.description, data.task_type,
        data.priority, data.due_date,
        data.due_time.isoformat() if data.due_time else None,
        data.reminder_at, data.recurrence,
        data.recurrence_interval,
        data.recurrence_end_date, data.notes
    )


def owned_task(cursor, user_id, task_id):
    record = one(cursor, """
        SELECT * FROM tasks
        WHERE task_id = %s AND user_id = %s
        FOR UPDATE
    """, (task_id, user_id))

    if not record:
        fail("Task not found.", 404)

    return record


def next_date(current, recurrence, interval):
    if recurrence == "daily":
        return current + timedelta(days=interval)

    if recurrence == "weekly":
        return current + timedelta(weeks=interval)

    months = interval * (12 if recurrence == "yearly" else 1)

    index = current.year * 12 + current.month - 1 + months
    year, month = divmod(index, 12)
    month += 1

    day = min(
        current.day,
        calendar.monthrange(year, month)[1]
    )

    return date(year, month, day)


@router.get("/tasks")
def get_tasks():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        tasks = rows(cursor, """
            SELECT t.*, f.farm_name, p.plot_name,
                   TIME_FORMAT(t.due_time, '%%H:%%i')
                       AS display_time,
                   CASE
                       WHEN t.archived_at IS NOT NULL
                           THEN 'archived'
                       WHEN t.status IN ('completed','cancelled')
                           THEN t.status
                       WHEN t.due_date < CURRENT_DATE
                           THEN 'overdue'
                       WHEN t.due_date = CURRENT_DATE
                           AND t.due_time < CURRENT_TIME
                           THEN 'overdue'
                       WHEN t.due_date = CURRENT_DATE
                           THEN 'due_today'
                       WHEN t.due_date <= CURRENT_DATE + INTERVAL 7 DAY
                           THEN 'upcoming'
                       ELSE 'scheduled'
                   END AS deadline_status
            FROM tasks t
            JOIN farms f ON f.farm_id = t.farm_id
            LEFT JOIN plots p ON p.plot_id = t.plot_id
            WHERE t.user_id = %s
            ORDER BY t.due_date, t.task_id
        """, (user_id,))

        for task in tasks:
            # MySQL TIME values may be Python timedeltas.
            task["due_time"] = task.pop("display_time")

        financial = rows(cursor, """
            SELECT l.source_type, l.source_id,
                   l.balance_type, l.due_date,
                   l.outstanding_amount, l.payment_status,
                   f.farm_name, c.contact_name
            FROM ledger_payment_status l
            JOIN farms f ON f.farm_id = l.farm_id
            LEFT JOIN contacts c
              ON c.contact_id = l.contact_id
            WHERE l.user_id = %s
              AND l.outstanding_amount > 0
              AND l.due_date <= CURRENT_DATE + INTERVAL 7 DAY
            ORDER BY l.due_date
        """, (user_id,))

        leases = rows(cursor, """
            SELECT l.lease_id, l.landlord_name,
                   l.end_date, l.lease_amount,
                   p.plot_name, f.farm_name
            FROM leases l
            JOIN plots p ON p.plot_id = l.plot_id
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
              AND f.is_active = TRUE
              AND p.is_active = TRUE
              AND l.end_date BETWEEN CURRENT_DATE
                  AND CURRENT_DATE + INTERVAL 30 DAY
            ORDER BY l.end_date
        """, (user_id,))

        return {
            "tasks": tasks,
            "financial_reminders": financial,
            "lease_reminders": leases
        }


@router.post(
    "/tasks", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_task(data: Task):
    with database_session() as cursor:
        user_id = writer(cursor)

        previous = one(cursor, """
            SELECT task_id FROM tasks
            WHERE task_uuid = %s AND user_id = %s
        """, (str(data.token), user_id))

        if previous:
            return previous

        farm(cursor, user_id, data.farm_id)

        location(
            cursor, data.farm_id,
            data.plot_id, data.season_id
        )

        cursor.execute("""
            INSERT INTO tasks (
                task_uuid, user_id, farm_id,
                plot_id, season_id, title,
                description, task_type, priority,
                due_date, due_time, reminder_at,
                recurrence, recurrence_interval,
                recurrence_end_date, notes
            )
            VALUES (
                %s,%s,%s,%s,%s,%s,%s,%s,
                %s,%s,%s,%s,%s,%s,%s,%s
            )
        """, (
            str(data.token), user_id,
            *task_values(data)
        ))

        return {"task_id": cursor.lastrowid}


@router.post(
    "/tasks/{task_id}/update",
    dependencies=[Depends(require_json)]
)
def edit_task(task_id: int, data: Task):
    with database_session() as cursor:
        user_id = writer(cursor)
        record = owned_task(cursor, user_id, task_id)

        if (
            record["archived_at"]
            or record["status"] in ("completed", "cancelled")
        ):
            fail("Finished or archived tasks cannot be edited.")

        farm(cursor, user_id, data.farm_id)

        location(
            cursor, data.farm_id,
            data.plot_id, data.season_id
        )

        cursor.execute("""
            UPDATE tasks SET
                farm_id = %s, plot_id = %s,
                season_id = %s, title = %s,
                description = %s, task_type = %s,
                priority = %s, due_date = %s,
                due_time = %s, reminder_at = %s,
                recurrence = %s, recurrence_interval = %s,
                recurrence_end_date = %s, notes = %s,
                reminder_sent_at = NULL
            WHERE task_id = %s
        """, (*task_values(data), task_id))

        return {"message": "Task updated."}


@router.post(
    "/tasks/{task_id}/status",
    dependencies=[Depends(require_json)]
)
def change_status(task_id: int, data: TaskStatus):
    with database_session() as cursor:
        user_id = writer(cursor)
        record = owned_task(cursor, user_id, task_id)

        if record["archived_at"]:
            fail("Task is archived.")

        if record["status"] == data.status:
            return {"message": "Task already updated."}

        if record["status"] in ("completed", "cancelled"):
            fail("Task is already finished.")

        cursor.execute("""
            UPDATE tasks
            SET status = %s,
                completed_at = CASE
                    WHEN %s = 'completed'
                    THEN CURRENT_TIMESTAMP
                    ELSE NULL
                END
            WHERE task_id = %s
        """, (data.status, data.status, task_id))

        new_task_id = None

        if (
            data.status == "completed"
            and record["recurrence"] != "none"
        ):
            deadline = next_date(
                record["due_date"],
                record["recurrence"],
                record["recurrence_interval"]
            )

            end = record["recurrence_end_date"]

            if not end or deadline <= end:
                reminder = record["reminder_at"]

                if reminder:
                    reminder += deadline - record["due_date"]

                cursor.execute("""
                    INSERT INTO tasks (
                        task_uuid, user_id, farm_id,
                        plot_id, season_id, title,
                        description, task_type, priority,
                        due_date, due_time, reminder_at,
                        recurrence, recurrence_interval,
                        recurrence_end_date,
                        previous_task_id, notes
                    )
                    VALUES (
                        %s,%s,%s,%s,%s,%s,%s,%s,%s,
                        %s,%s,%s,%s,%s,%s,%s,%s
                    )
                """, (
                    str(uuid4()), user_id,
                    record["farm_id"],
                    record["plot_id"],
                    record["season_id"],
                    record["title"],
                    record["description"],
                    record["task_type"],
                    record["priority"],
                    deadline,
                    record["due_time"],
                    reminder,
                    record["recurrence"],
                    record["recurrence_interval"],
                    end,
                    task_id,
                    record["notes"]
                ))

                new_task_id = cursor.lastrowid

        return {
            "message": "Task status updated.",
            "next_task_id": new_task_id
        }


@router.post(
    "/tasks/{task_id}/archive",
    dependencies=[Depends(require_json)]
)
def archive_task(task_id: int):
    with database_session() as cursor:
        user_id = writer(cursor)
        record = owned_task(cursor, user_id, task_id)

        if record["status"] not in ("completed", "cancelled"):
            fail("Complete or cancel the task before archiving.")

        cursor.execute("""
            UPDATE tasks
            SET archived_at = CURRENT_TIMESTAMP
            WHERE task_id = %s
        """, (task_id,))

        return {"message": "Task archived."}


@router.get("/task-notifications")
def pending_notifications():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        settings = one(cursor, """
            SELECT notifications_enabled
            FROM user_settings
            WHERE user_id = %s
        """, (user_id,))

        if settings and not settings["notifications_enabled"]:
            return {"notifications": []}

        records = rows(cursor, """
            SELECT task_id, title, reminder_at
            FROM tasks
            WHERE user_id = %s
              AND archived_at IS NULL
              AND status IN ('pending','in_progress')
              AND reminder_at <= CURRENT_TIMESTAMP
              AND reminder_sent_at IS NULL
            ORDER BY reminder_at
            LIMIT 20
        """, (user_id,))

        return {"notifications": records}


@router.post(
    "/tasks/{task_id}/notified",
    dependencies=[Depends(require_json)]
)
def mark_notified(task_id: int):
    with database_session() as cursor:
        user_id = writer(cursor)
        owned_task(cursor, user_id, task_id)

        cursor.execute("""
            UPDATE tasks
            SET reminder_sent_at = CURRENT_TIMESTAMP
            WHERE task_id = %s
              AND status IN ('pending','in_progress')
              AND reminder_at <= CURRENT_TIMESTAMP
              AND reminder_sent_at IS NULL
        """, (task_id,))

        return {"message": "Reminder acknowledged."}


# Weather integration uses fixed trusted provider endpoints.
# User input is passed only as encoded query parameters.

def provider_json(endpoint, parameters):
    try:
        url = endpoint + "?" + urlencode(parameters)

        with urlopen(url, timeout=8) as response:
            raw = response.read(2000001)

        if len(raw) > 2000000:
            raise ValueError("Unexpected response size.")

        result = json.loads(raw)

        if result.get("error"):
            raise ValueError("Provider returned an error.")

        return result

    except Exception:
        raise HTTPException(
            502,
            "Weather service unavailable. Check internet connection."
        )


@router.get("/weather/locations")
def weather_locations(
    city: str = Query(min_length=2, max_length=100)
):
    result = provider_json(
        "https://geocoding-api.open-meteo.com/v1/search",
        {
            "name": city,
            "countryCode": "PK",
            "count": 10,
            "language": "en",
            "format": "json"
        }
    )

    locations = [
        {
            "name": item["name"],
            "region": item.get("admin1", ""),
            "district": item.get("admin2", ""),
            "latitude": item["latitude"],
            "longitude": item["longitude"]
        }
        for item in result.get("results", [])
        if item.get("country_code") == "PK"
    ]

    return {"locations": locations}


@router.get("/weather/forecast")
def weather_forecast(
    latitude: float = Query(ge=-90, le=90),
    longitude: float = Query(ge=-180, le=180)
):
    result = provider_json(
        "https://api.open-meteo.com/v1/forecast",
        {
            "latitude": latitude,
            "longitude": longitude,
            "current": (
                "temperature_2m,relative_humidity_2m,"
                "weather_code,wind_speed_10m,precipitation"
            ),
            "daily": (
                "weather_code,temperature_2m_max,"
                "temperature_2m_min,precipitation_sum,"
                "precipitation_probability_max,"
                "wind_speed_10m_max"
            ),
            "timezone": "Asia/Karachi",
            "forecast_days": 7,
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "precipitation_unit": "mm"
        }
    )

    current = result.get("current", {})
    daily = result.get("daily", {})
    forecast = []

    keys = [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_sum",
        "precipitation_probability_max",
        "wind_speed_10m_max"
    ]

    for index, day in enumerate(daily.get("time", [])):
        entry = {"date": day}

        for key in keys:
            values = daily.get(key) or []

            entry[key] = (
                values[index] if index < len(values) else None
            )

        alerts = []

        high = entry["temperature_2m_max"]
        low = entry["temperature_2m_min"]
        rain = entry["precipitation_probability_max"]
        wind = entry["wind_speed_10m_max"]

        if high is not None and high >= 38:
            alerts.append("High temperature: review crop water needs.")

        if low is not None and low <= 2:
            alerts.append("Frost risk: inspect vulnerable crops.")

        if rain is not None and rain >= 60:
            alerts.append("Rain likely: review irrigation and spraying plans.")

        if wind is not None and wind >= 25:
            alerts.append("Strong wind: review spray drift risk.")

        entry["alerts"] = alerts

        forecast.append(entry)

    return {
        "current": current,
        "forecast": forecast,
        "source": "Open-Meteo",
        "timezone": "Asia/Karachi"
    }
