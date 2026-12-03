
import base64
from io import BytesIO
from pathlib import Path
from typing import Literal
from uuid import UUID, uuid4
from datetime import date
from decimal import Decimal

from PIL import Image
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ConfigDict, model_validator

from land import database_session, get_local_user, require_json

router = APIRouter(prefix="/api", tags=["Detection and Treatment"])

STORAGE = Path(__file__).resolve().parent / "storage" / "scans"
STORAGE.mkdir(parents=True, exist_ok=True)

Confidence = Decimal
PlantClass = Literal["cotton", "weed", "objects", "conflict"]


class Model(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )


class Detection(Model):
    plant_class: PlantClass
    common_name: str | None = Field(None, max_length=150)
    scientific_name: str | None = Field(None, max_length=150)
    confidence: Confidence = Field(ge=0, le=100)
    growth_stage: Literal[
        "Seedling", "Vegetative", "Reproductive"
    ] | None = None
    growth_confidence: Confidence | None = Field(
        None, ge=0, le=100
    )
    status: Literal["identified", "unknown", "conflict", "object"]
    box: tuple[int, int, int, int]


class Scan(Model):
    scan_uuid: UUID
    source: Literal["image", "live", "video"]
    mode: Literal["fast", "precision"]
    width: int = Field(gt=0, le=4096)
    height: int = Field(gt=0, le=4096)
    threshold: Confidence = Field(ge=0, le=100)
    processing_ms: Decimal = Field(ge=0, lt=1000000000)
    simulation: bool = False
    spray_recommended: bool = False
    original: str = Field(max_length=12000000)
    processed: str = Field(max_length=12000000)
    detections: list[Detection] = Field(max_length=5000)

    @model_validator(mode="after")
    def validate_boxes(self):
        for item in self.detections:
            x1, y1, x2, y2 = item.box
            if not (
                0 <= x1 < x2 <= self.width
                and 0 <= y1 < y2 <= self.height
            ):
                raise ValueError("Invalid detection coordinates.")
        return self


class Association(Model):
    plot_id: int | None = Field(None, gt=0)
    season_id: int | None = Field(None, gt=0)


class Treatment(Model):
    treatment_uuid: UUID
    scan_id: int = Field(gt=0)
    detection_ids: list[int] = Field(
        min_length=1, max_length=5000
    )
    treatment_method: Literal[
        "manual_removal", "herbicide", "mechanical", "other"
    ]
    treatment_date: date | None = None
    herbicide_name: str | None = Field(None, max_length=150)
    chemical_quantity: Decimal = Field(
        Decimal("0"), ge=0, max_digits=12, decimal_places=3
    )
    chemical_unit: Literal[
        "ml", "litre", "gram", "kg"
    ] | None = None
    chemical_cost: Decimal = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=2
    )
    labour_cost: Decimal = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=2
    )
    equipment_cost: Decimal = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=2
    )
    other_cost: Decimal = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=2
    )
    notes: str | None = Field(None, max_length=5000)

    @model_validator(mode="after")
    def validate_quantity(self):
        if self.chemical_quantity > 0 and not self.chemical_unit:
            raise ValueError("Chemical unit is required.")
        if self.treatment_method == "herbicide" and not self.herbicide_name:
            raise ValueError("Herbicide name is required.")
        return self


class TreatmentUpdate(Model):
    status: Literal["in_progress", "completed", "cancelled"]
    treatment_date: date | None = None
    outcome: Literal[
        "treated", "removed", "regrowth", "unsuccessful"
    ] | None = None


def decode_image(value, width, height):
    try:
        prefix, encoded = value.split(",", 1)

        if prefix != "data:image/jpeg;base64":
            raise ValueError("Unsupported format")

        data = base64.b64decode(encoded, validate=True)

        with Image.open(BytesIO(data)) as image:
            if image.format != "JPEG":
                raise ValueError("Expected JPEG")

            if image.size != (width, height):
                raise ValueError("Incorrect image dimensions")

            image.load()

            output = BytesIO()
            image.convert("RGB").save(
                output, format="JPEG", quality=90
            )

            return output.getvalue()

    except Exception:
        raise HTTPException(422, "Invalid scan image.")


def owned_scan(cursor, scan_id, user_id):
    cursor.execute("""
        SELECT s.*, ss.user_id, ss.plot_id,
               ss.season_id, ss.source
        FROM scans s
        JOIN scan_sessions ss
          ON ss.session_id = s.session_id
        WHERE s.scan_id = %s AND ss.user_id = %s
        FOR UPDATE
    """, (scan_id, user_id))

    result = cursor.fetchone()

    if not result:
        raise HTTPException(404, "Scan not found.")

    return result


@router.post(
    "/scans", status_code=201,
    dependencies=[Depends(require_json)]
)
def save_scan(scan: Scan):

    original = decode_image(
        scan.original, scan.width, scan.height
    )
    processed = decode_image(
        scan.processed, scan.width, scan.height
    )

    with database_session() as cursor:
        user_id = get_local_user(cursor)

        # Serialize duplicate checks for this local profile.
        cursor.execute("""
            SELECT user_id FROM users
            WHERE user_id = %s FOR UPDATE
        """, (user_id,))
        cursor.fetchone()

        cursor.execute("""
            SELECT s.scan_id
            FROM scans s
            JOIN scan_sessions ss
              ON ss.session_id = s.session_id
            WHERE s.scan_uuid = %s
              AND ss.user_id = %s
            FOR UPDATE
        """, (str(scan.scan_uuid), user_id))

        previous = cursor.fetchone()

        if previous:
            return {
                "scan_id": previous["scan_id"],
                "duplicate": True
            }

        token = uuid4().hex

        original_name = f"{token}-original.jpg"
        processed_name = f"{token}-processed.jpg"

        cursor.execute("""
            INSERT INTO scan_sessions (
                user_id, session_uuid, source,
                detection_mode, status, ended_at, notes
            )
            VALUES (%s,%s,%s,%s,'completed',
                    CURRENT_TIMESTAMP(3),%s)
        """, (
            user_id, str(uuid4()),
            scan.source, scan.mode,
            "Stored detection snapshot"
        ))

        session_id = cursor.lastrowid

        cursor.execute("""
            INSERT INTO scans (
                session_id, scan_uuid,
                original_image_path, processed_image_path,
                image_width, image_height,
                detection_mode, confidence_threshold,
                processing_ms, simulation_enabled,
                spray_recommended
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            session_id, str(scan.scan_uuid),
            original_name, processed_name,
            scan.width, scan.height,
            scan.mode, round(scan.threshold, 2),
            round(scan.processing_ms, 3),
            scan.simulation,
            scan.simulation and scan.spray_recommended
        ))

        scan_id = cursor.lastrowid

        rows = [
            (
                scan_id, index, item.plant_class,
                item.common_name, item.scientific_name,
                round(item.confidence, 2),
                item.growth_stage,
                round(item.growth_confidence, 2)
                    if item.growth_confidence is not None
                    else None,
                item.status, *item.box
            )
            for index, item in enumerate(scan.detections, 1)
        ]

        if rows:
            cursor.executemany("""
                INSERT INTO detections (
                    scan_id, detection_number, plant_class,
                    common_name, scientific_name,
                    detection_confidence, growth_stage,
                    growth_confidence, identification_status,
                    box_x1, box_y1, box_x2, box_y2
                )
                VALUES (
                    %s,%s,%s,%s,%s,%s,%s,
                    %s,%s,%s,%s,%s,%s
                )
            """, rows)

        try:
            (STORAGE / original_name).write_bytes(original)
            (STORAGE / processed_name).write_bytes(processed)

        except OSError:
            (STORAGE / original_name).unlink(missing_ok=True)
            (STORAGE / processed_name).unlink(missing_ok=True)

            raise HTTPException(503, "Image storage unavailable.")

        return {"scan_id": scan_id, "duplicate": False}


@router.get("/scans")
def list_scans(
    source: Literal["image", "live", "video"] | None = None,
    plot_id: int | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
    species: str | None = None,
    offset: int = 0
):
    if offset < 0:
        raise HTTPException(422, "Invalid page offset.")

    with database_session() as cursor:
        user_id = get_local_user(cursor)

        query = """
            SELECT s.scan_id, s.scanned_at,
                   s.detection_mode, s.processing_ms,
                   ss.source, ss.plot_id, ss.season_id,
                   p.plot_name, c.crop_name,
                   (SELECT COUNT(*) FROM detections d
                    WHERE d.scan_id = s.scan_id) AS total,
                   (SELECT COUNT(*) FROM detections d
                    WHERE d.scan_id = s.scan_id
                      AND d.plant_class = 'weed') AS weeds,
                   (SELECT AVG(detection_confidence)
                    FROM detections d
                    WHERE d.scan_id = s.scan_id) AS confidence
            FROM scans s
            JOIN scan_sessions ss
              ON ss.session_id = s.session_id
            LEFT JOIN plots p ON p.plot_id = ss.plot_id
            LEFT JOIN crop_seasons cs
              ON cs.season_id = ss.season_id
            LEFT JOIN crops c ON c.crop_id = cs.crop_id
            WHERE ss.user_id = %s
        """

        params = [user_id]

        if source:
            query += " AND ss.source = %s"
            params.append(source)

        if plot_id:
            query += " AND ss.plot_id = %s"
            params.append(plot_id)

        if start_date:
            query += " AND DATE(s.scanned_at) >= %s"
            params.append(start_date)

        if end_date:
            query += " AND DATE(s.scanned_at) <= %s"
            params.append(end_date)

        if species:
            query += """
                AND EXISTS (
                    SELECT 1 FROM detections d
                    WHERE d.scan_id = s.scan_id
                    AND (
                        d.common_name LIKE %s
                        OR d.scientific_name LIKE %s
                    )
                )
            """
            params.extend([f"%{species}%", f"%{species}%"])

        query += """
            ORDER BY s.scanned_at DESC, s.scan_id DESC
            LIMIT 51 OFFSET %s
        """
        params.append(offset)

        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()

        return {
            "scans": rows[:50],
            "has_more": len(rows) > 50
        }


@router.get("/scans/{scan_id}")
def scan_details(scan_id: int):
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        scan = owned_scan(cursor, scan_id, user_id)

        scan.pop("original_image_path", None)
        scan.pop("processed_image_path", None)

        cursor.execute("""
            SELECT d.*,
                (
                    SELECT GROUP_CONCAT(
                        DISTINCT td.outcome
                    )
                    FROM treatment_detections td
                    JOIN treatments t
                      ON t.treatment_id = td.treatment_id
                    WHERE td.detection_id = d.detection_id
                      AND t.status != 'cancelled'
                ) AS recorded_outcomes
            FROM detections d
            WHERE d.scan_id = %s
            ORDER BY d.detection_number
        """, (scan_id,))

        return {
            "scan": scan,
            "detections": cursor.fetchall()
        }


@router.get("/scans/{scan_id}/image/{variant}")
def scan_image(
    scan_id: int,
    variant: Literal["original", "processed"]
):
    with database_session() as cursor:
        user_id = get_local_user(cursor)
        scan = owned_scan(cursor, scan_id, user_id)

        filename = scan[f"{variant}_image_path"]

        if not filename:
            raise HTTPException(404, "Image not found.")

        path = (STORAGE / filename).resolve()

        if path.parent != STORAGE.resolve() or not path.is_file():
            raise HTTPException(404, "Image not found.")

        return FileResponse(
            path,
            media_type="image/jpeg",
            headers={"Cache-Control": "no-store"}
        )


@router.post(
    "/scans/{scan_id}/associate",
    dependencies=[Depends(require_json)]
)
def associate_scan(scan_id: int, data: Association):
    with database_session() as cursor:
        user_id = get_local_user(cursor)
        scan = owned_scan(cursor, scan_id, user_id)

        cursor.execute("""
            SELECT td.treatment_id
            FROM treatment_detections td
            JOIN detections d
              ON d.detection_id = td.detection_id
            WHERE d.scan_id = %s LIMIT 1
            FOR UPDATE
        """, (scan_id,))

        if cursor.fetchone():
            raise HTTPException(
                409, "Association is locked by treatment history."
            )

        if data.plot_id:
            cursor.execute("""
                SELECT p.plot_id
                FROM plots p
                JOIN farms f ON f.farm_id = p.farm_id
                WHERE p.plot_id = %s
                  AND f.user_id = %s
                  AND p.is_active = TRUE
                  AND f.is_active = TRUE
                FOR UPDATE
            """, (data.plot_id, user_id))

            if not cursor.fetchone():
                raise HTTPException(404, "Plot not found.")

        if data.season_id:
            cursor.execute("""
                SELECT season_id FROM crop_seasons
                WHERE season_id = %s AND plot_id = %s
                AND status != 'cancelled'
                FOR UPDATE
            """, (data.season_id, data.plot_id))

            if not cursor.fetchone():
                raise HTTPException(422, "Invalid crop season.")

        cursor.execute("""
            UPDATE scan_sessions
            SET plot_id = %s, season_id = %s
            WHERE session_id = %s
        """, (
            data.plot_id, data.season_id,
            scan["session_id"]
        ))

        return {"message": "Scan association updated."}


@router.post(
    "/treatments", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_treatment(data: Treatment):
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        scan = owned_scan(cursor, data.scan_id, user_id)

        cursor.execute("""
            SELECT treatment_id FROM treatments
            WHERE treatment_uuid = %s AND user_id = %s
            FOR UPDATE
        """, (str(data.treatment_uuid), user_id))

        previous = cursor.fetchone()

        if previous:
            return previous

        ids = sorted(set(data.detection_ids))
        placeholders = ",".join(["%s"] * len(ids))

        cursor.execute(f"""
            SELECT detection_id
            FROM detections
            WHERE scan_id = %s
              AND plant_class = 'weed'
              AND detection_id IN ({placeholders})
            FOR UPDATE
        """, (data.scan_id, *ids))

        if len(cursor.fetchall()) != len(ids):
            raise HTTPException(422, "Select valid weed detections.")

        cursor.execute(f"""
            SELECT td.detection_id
            FROM treatment_detections td
            JOIN treatments t
              ON t.treatment_id = td.treatment_id
            WHERE td.detection_id IN ({placeholders})
              AND t.status IN ('pending', 'in_progress')
            LIMIT 1 FOR UPDATE
        """, tuple(ids))

        if cursor.fetchone():
            raise HTTPException(
                409, "A selected weed already has unfinished treatment."
            )

        cursor.execute("""
            INSERT INTO treatments (
                treatment_uuid, user_id, plot_id,
                season_id, treatment_date, treatment_method,
                herbicide_name, chemical_quantity,
                chemical_unit, chemical_cost, labour_cost,
                equipment_cost, other_cost, notes
            )
            VALUES (
                %s,%s,%s,%s,%s,%s,%s,
                %s,%s,%s,%s,%s,%s,%s
            )
        """, (
            str(data.treatment_uuid), user_id,
            scan["plot_id"], scan["season_id"],
            data.treatment_date, data.treatment_method,
            data.herbicide_name, data.chemical_quantity,
            data.chemical_unit, data.chemical_cost,
            data.labour_cost, data.equipment_cost,
            data.other_cost, data.notes
        ))

        treatment_id = cursor.lastrowid

        cursor.executemany("""
            INSERT INTO treatment_detections (
                treatment_id, detection_id
            )
            VALUES (%s,%s)
        """, [(treatment_id, item) for item in ids])

        return {"treatment_id": treatment_id}


@router.get("/treatments")
def list_treatments():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT t.*, p.plot_name,
                (
                    SELECT COUNT(*)
                    FROM treatment_detections td
                    WHERE td.treatment_id = t.treatment_id
                ) AS weed_count,
                (
                    SELECT GROUP_CONCAT(DISTINCT td.outcome)
                    FROM treatment_detections td
                    WHERE td.treatment_id = t.treatment_id
                ) AS outcomes
            FROM treatments t
            LEFT JOIN plots p ON p.plot_id = t.plot_id
            WHERE t.user_id = %s
            ORDER BY t.treatment_id DESC
        """, (user_id,))

        return {"treatments": cursor.fetchall()}


@router.post(
    "/treatments/{treatment_id}/status",
    dependencies=[Depends(require_json)]
)
def update_treatment(
    treatment_id: int,
    data: TreatmentUpdate
):
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        cursor.execute("""
            SELECT status FROM treatments
            WHERE treatment_id = %s AND user_id = %s
            FOR UPDATE
        """, (treatment_id, user_id))

        record = cursor.fetchone()

        if not record:
            raise HTTPException(404, "Treatment not found.")

        transitions = {
            "pending": ["in_progress", "completed", "cancelled"],
            "in_progress": ["completed", "cancelled"],
            "completed": [],
            "cancelled": []
        }

        if data.status not in transitions[record["status"]]:
            raise HTTPException(409, "Invalid status change.")

        if data.status == "completed":
            cursor.execute("SELECT CURRENT_DATE AS today")
            today = cursor.fetchone()["today"]

            if (
                not data.treatment_date
                or data.treatment_date > today
                or not data.outcome
            ):
                raise HTTPException(
                    422, "Actual date and verified outcome required."
                )

            cursor.execute("""
                UPDATE treatment_detections
                SET outcome = %s,
                    verified_at = CURRENT_TIMESTAMP
                WHERE treatment_id = %s
            """, (data.outcome, treatment_id))

        elif data.outcome is not None:
            raise HTTPException(
                422, "Only completed treatments accept outcomes."
            )

        cursor.execute("""
            UPDATE treatments
            SET status = %s,
                treatment_date = COALESCE(%s, treatment_date)
            WHERE treatment_id = %s
        """, (
            data.status, data.treatment_date,
            treatment_id
        ))

        return {"message": "Treatment updated."}
