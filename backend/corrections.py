
"""Financial corrections with preserved transaction history."""

from decimal import Decimal
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from land import database_session, get_local_user, require_json


router = APIRouter(
    prefix="/api",
    tags=["Financial Corrections"]
)

Kind = Literal[
    "expense", "sale", "loan", "payment", "stock"
]

INCOMING = {
    "opening_stock",
    "purchase",
    "harvest",
    "adjustment_in"
}

STANDALONE = {
    "opening_stock",
    "adjustment_in",
    "adjustment_out"
}

RECORDS = {
    "expense": ("expenses", "expense_id", "active"),
    "sale": ("sales", "sale_id", "posted"),
    "loan": ("loans", "loan_id", "posted"),
    "payment": ("payments", "payment_id", "posted")
}


class Correction(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )

    reason: str = Field(min_length=5, max_length=500)


def fail(message, status=409):
    raise HTTPException(
        status_code=status,
        detail=message
    )


def one(cursor, query, params=()):
    cursor.execute(query, params)
    return cursor.fetchone()


def rows(cursor, query, params=()):
    cursor.execute(query, params)
    return cursor.fetchall()


def writer(cursor):
    user_id = get_local_user(cursor)

    user = one(
        cursor,
        """
        SELECT user_id
        FROM users
        WHERE user_id = %s
          AND is_active = TRUE
        FOR UPDATE
        """,
        (user_id,)
    )

    if not user:
        fail("Account unavailable.", 403)

    return user_id


def owned_record(cursor, kind, record_id, user_id):
    table, key, _ = RECORDS[kind]

    record = one(
        cursor,
        f"""
        SELECT *
        FROM {table}
        WHERE {key} = %s
          AND user_id = %s
        FOR UPDATE
        """,
        (record_id, user_id)
    )

    if not record:
        fail("Transaction not found.", 404)

    return record


def ensure_no_payments(cursor, kind, record_id):
    key = RECORDS[kind][1]

    result = one(
        cursor,
        f"""
        SELECT COUNT(*) AS total
        FROM payment_allocations a
        JOIN payments p
          ON p.payment_id = a.payment_id
        WHERE a.{key} = %s
          AND p.status = 'posted'
        """,
        (record_id,)
    )

    if result["total"]:
        fail(
            "This transaction has posted payments. "
            "Correct erroneous payment entries first."
        )


def cancel_linked_tasks(cursor, kind, record_id, user_id):
    if kind not in ("expense", "sale", "loan"):
        return

    key = RECORDS[kind][1]

    cursor.execute(
        f"""
        UPDATE tasks
        SET status = 'cancelled',
            notes = CONCAT(
                COALESCE(notes, ''),
                '\\nCancelled: linked financial record voided.'
            )
        WHERE {key} = %s
          AND user_id = %s
          AND status IN ('pending', 'in_progress')
        """,
        (record_id, user_id)
    )


def mark_voided(cursor, kind, record_id, reason):
    table, key, _ = RECORDS[kind]

    cursor.execute(
        f"""
        UPDATE {table}
        SET status = 'voided',
            notes = CONCAT(
                COALESCE(notes, ''),
                '\\n[VOIDED ',
                CURRENT_TIMESTAMP,
                '] ',
                %s
            )
        WHERE {key} = %s
        """,
        (reason, record_id)
    )


def owned_movement(cursor, movement_id, user_id):
    movement = one(
        cursor,
        """
        SELECT m.*, i.inventory_type,
               i.item_name, i.farm_id
        FROM stock_movements m
        JOIN inventory_items i
          ON i.inventory_id = m.inventory_id
        JOIN farms f
          ON f.farm_id = i.farm_id
        WHERE m.movement_id = %s
          AND f.user_id = %s
        FOR UPDATE
        """,
        (movement_id, user_id)
    )

    if not movement:
        fail("Stock movement not found.", 404)

    return movement


def existing_reversal(cursor, movement_id):
    return one(
        cursor,
        """
        SELECT movement_id
        FROM stock_movements
        WHERE reversal_of = %s
        """,
        (movement_id,)
    )


def reverse_stock(cursor, movement_id, user_id, reason):
    movement = owned_movement(
        cursor, movement_id, user_id
    )

    if movement["reversal_of"] is not None:
        fail("A reversal cannot itself be reversed.")

    previous = existing_reversal(
        cursor, movement_id
    )

    if previous:
        fail("This stock movement was already reversed.")

    if movement["treatment_id"] is not None:
        fail(
            "Treatment-linked stock must be corrected "
            "through the treatment workflow."
        )

    cursor.execute(
        """
        SELECT inventory_id
        FROM inventory_items
        WHERE inventory_id = %s
        FOR UPDATE
        """,
        (movement["inventory_id"],)
    )

    cursor.fetchone()

    history = rows(
        cursor,
        """
        SELECT movement_id, movement_type,
               quantity, total_value
        FROM stock_movements
        WHERE inventory_id = %s
        ORDER BY movement_id
        FOR UPDATE
        """,
        (movement["inventory_id"],)
    )

    if (
        not history
        or history[-1]["movement_id"] != movement_id
    ):
        fail(
            "Later stock transactions exist. "
            "Automatic reversal would require "
            "historical inventory cost recalculation."
        )

    quantity = Decimal("0")
    value = Decimal("0")

    for item in history:
        direction = (
            1 if item["movement_type"] in INCOMING
            else -1
        )

        quantity += direction * item["quantity"]
        value += direction * item["total_value"]

    incoming = movement["movement_type"] in INCOMING

    direction = -1 if incoming else 1

    remaining_quantity = (
        quantity + direction * movement["quantity"]
    )

    remaining_value = (
        value + direction * movement["total_value"]
    )

    if remaining_quantity < 0:
        fail(
            "Correction would produce negative stock."
        )

    if remaining_value < 0:
        fail(
            "Correction would produce negative "
            "inventory valuation."
        )

    reverse_type = (
        "adjustment_out"
        if incoming
        else "adjustment_in"
    )

    cursor.execute(
        """
        INSERT INTO stock_movements (
            movement_uuid,
            inventory_id,
            plot_id,
            season_id,
            contact_id,
            movement_type,
            movement_date,
            quantity,
            unit_cost,
            reversal_of,
            notes
        )
        VALUES (
            %s, %s, %s, %s, %s, %s,
            NOW(), %s, %s, %s, %s
        )
        """,
        (
            str(uuid4()),
            movement["inventory_id"],
            movement["plot_id"],
            movement["season_id"],
            movement["contact_id"],
            reverse_type,
            movement["quantity"],
            movement["unit_cost"],
            movement_id,
            f"Correction of movement #{movement_id}: {reason}"
        )
    )

    return cursor.lastrowid


def correct_expense(cursor, record, user_id, reason):
    expense_id = record["expense_id"]

    if record["treatment_id"] is not None:
        fail(
            "Treatment-linked expenses must be corrected "
            "through the treatment workflow."
        )

    ensure_no_payments(
        cursor, "expense", expense_id
    )

    movement = one(
        cursor,
        """
        SELECT movement_id, movement_type
        FROM stock_movements
        WHERE expense_id = %s
        FOR UPDATE
        """,
        (expense_id,)
    )

    if record["accounting_type"] == "inventory_purchase":
        if not movement:
            fail(
                "The purchase has no associated stock movement. "
                "Manual review is required."
            )

        if movement["movement_type"] != "purchase":
            fail("Unexpected linked stock movement.")

        reverse_stock(
            cursor,
            movement["movement_id"],
            user_id,
            reason
        )

    elif movement:
        fail(
            "Unexpected inventory dependency. "
            "Manual review is required."
        )

    mark_voided(
        cursor, "expense", expense_id, reason
    )

    cancel_linked_tasks(
        cursor, "expense", expense_id, user_id
    )


def correct_sale(cursor, record, user_id, reason):
    sale_id = record["sale_id"]

    ensure_no_payments(
        cursor, "sale", sale_id
    )

    items = rows(
        cursor,
        """
        SELECT inventory_id,
               stock_movement_id,
               quantity_kg
        FROM sale_items
        WHERE sale_id = %s
        ORDER BY stock_movement_id DESC
        FOR UPDATE
        """,
        (sale_id,)
    )

    if not items:
        fail("Sale has no associated items.")

    inventory_ids = [
        item["inventory_id"]
        for item in items
    ]

    if len(set(inventory_ids)) != len(inventory_ids):
        fail(
            "Multiple sale lines share the same inventory. "
            "Manual review is required."
        )

    for item in items:
        movement_id = item["stock_movement_id"]

        if movement_id is None:
            fail("Sale has a missing stock movement.")

        movement = owned_movement(
            cursor, movement_id, user_id
        )

        if (
            movement["movement_type"] != "sale"
            or movement["inventory_id"]
               != item["inventory_id"]
            or movement["quantity"]
               != item["quantity_kg"]
        ):
            fail("Sale and stock records do not match.")

        reverse_stock(
            cursor, movement_id, user_id, reason
        )

    mark_voided(
        cursor, "sale", sale_id, reason
    )

    cancel_linked_tasks(
        cursor, "sale", sale_id, user_id
    )


def correct_loan(cursor, record, user_id, reason):
    loan_id = record["loan_id"]

    ensure_no_payments(
        cursor, "loan", loan_id
    )

    mark_voided(
        cursor, "loan", loan_id, reason
    )

    cancel_linked_tasks(
        cursor, "loan", loan_id, user_id
    )


def correct_payment(cursor, record, user_id, reason):
    payment_id = record["payment_id"]

    allocations = rows(
        cursor,
        """
        SELECT *
        FROM payment_allocations
        WHERE payment_id = %s
        FOR UPDATE
        """,
        (payment_id,)
    )

    total = sum(
        (
            a["allocated_amount"]
            for a in allocations
        ),
        Decimal("0")
    )

    if not allocations or total != record["amount"]:
        fail(
            "Payment allocations do not match the "
            "payment amount. Manual review is required."
        )

    for allocation in allocations:
        for kind in ("expense", "sale", "loan"):
            key = RECORDS[kind][1]

            if allocation[key] is not None:
                parent = owned_record(
                    cursor,
                    kind,
                    allocation[key],
                    user_id
                )

                if parent["status"] != RECORDS[kind][2]:
                    fail(
                        "Payment has an inactive "
                        "parent transaction."
                    )

    mark_voided(
        cursor, "payment", payment_id, reason
    )


@router.get("/corrections/{kind}")
def list_corrections(kind: Kind):
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        if kind == "expense":
            records = rows(
                cursor,
                """
                SELECT e.expense_id AS record_id,
                       f.farm_name,
                       e.expense_date AS record_date,
                       e.description AS label,
                       e.total_amount AS amount,
                       e.status,
                       e.notes
                FROM expenses e
                JOIN farms f
                  ON f.farm_id = e.farm_id
                WHERE e.user_id = %s
                ORDER BY e.expense_id DESC
                LIMIT 200
                """,
                (user_id,)
            )

        elif kind == "sale":
            records = rows(
                cursor,
                """
                SELECT s.sale_id AS record_id,
                       f.farm_name,
                       s.sale_date AS record_date,
                       s.invoice_number AS label,
                       COALESCE((
                           SELECT SUM(si.gross_amount)
                           FROM sale_items si
                           WHERE si.sale_id = s.sale_id
                       ), 0) -
                       s.commission -
                       s.transport_deduction -
                       s.other_deductions AS amount,
                       s.status,
                       s.notes
                FROM sales s
                JOIN farms f
                  ON f.farm_id = s.farm_id
                WHERE s.user_id = %s
                ORDER BY s.sale_id DESC
                LIMIT 200
                """,
                (user_id,)
            )

        elif kind == "loan":
            records = rows(
                cursor,
                """
                SELECT l.loan_id AS record_id,
                       f.farm_name,
                       l.loan_date AS record_date,
                       CONCAT(
                           l.loan_type, ' - ',
                           COALESCE(l.purpose, 'Loan')
                       ) AS label,
                       l.principal_amount AS amount,
                       l.status,
                       l.notes
                FROM loans l
                JOIN farms f
                  ON f.farm_id = l.farm_id
                WHERE l.user_id = %s
                ORDER BY l.loan_id DESC
                LIMIT 200
                """,
                (user_id,)
            )

        elif kind == "payment":
            records = rows(
                cursor,
                """
                SELECT p.payment_id AS record_id,
                       f.farm_name,
                       p.payment_date AS record_date,
                       CONCAT(
                           p.direction, ' - ',
                           p.payment_method
                       ) AS label,
                       p.amount,
                       p.status,
                       p.notes
                FROM payments p
                JOIN farms f
                  ON f.farm_id = p.farm_id
                WHERE p.user_id = %s
                ORDER BY p.payment_id DESC
                LIMIT 200
                """,
                (user_id,)
            )

        else:
            records = rows(
                cursor,
                """
                SELECT m.movement_id AS record_id,
                       f.farm_name,
                       m.movement_date AS record_date,
                       CONCAT(
                           i.item_name, ' - ',
                           m.movement_type
                       ) AS label,
                       m.quantity,
                       i.base_unit,
                       m.total_value AS amount,
                       CASE
                           WHEN EXISTS (
                               SELECT 1
                               FROM stock_movements r
                               WHERE r.reversal_of = m.movement_id
                           ) THEN 'reversed'
                           ELSE 'recorded'
                       END AS status,
                       m.notes
                FROM stock_movements m
                JOIN inventory_items i
                  ON i.inventory_id = m.inventory_id
                JOIN farms f
                  ON f.farm_id = i.farm_id
                WHERE f.user_id = %s
                  AND i.inventory_type = 'supply'
                  AND m.expense_id IS NULL
                  AND m.treatment_id IS NULL
                  AND m.reversal_of IS NULL
                  AND m.movement_type IN (
                      'opening_stock',
                      'adjustment_in',
                      'adjustment_out'
                  )
                  AND NOT EXISTS (
                      SELECT 1
                      FROM sale_items si
                      WHERE si.stock_movement_id = m.movement_id
                  )
                ORDER BY m.movement_id DESC
                LIMIT 200
                """,
                (user_id,)
            )

        return {
            "records": records,
            "kind": kind
        }


@router.post(
    "/corrections/{kind}/{record_id}",
    dependencies=[Depends(require_json)]
)
def apply_correction(
    kind: Kind,
    record_id: int,
    data: Correction
):
    with database_session() as cursor:
        user_id = writer(cursor)

        if kind == "stock":
            movement = owned_movement(
                cursor, record_id, user_id
            )

            if existing_reversal(cursor, record_id):
                return {
                    "message": "Already reversed.",
                    "record_id": record_id
                }

            linked_sale = one(
                cursor,
                """
                SELECT sale_item_id
                FROM sale_items
                WHERE stock_movement_id = %s
                """,
                (record_id,)
            )

            if (
                movement["movement_type"] not in STANDALONE
                or movement["inventory_type"] != "supply"
                or movement["expense_id"] is not None
                or movement["treatment_id"] is not None
                or linked_sale
            ):
                fail(
                    "This movement requires correction "
                    "through its original transaction."
                )

            reversal_id = reverse_stock(
                cursor, record_id, user_id, data.reason
            )

            return {
                "message": "Stock movement reversed.",
                "record_id": record_id,
                "reversal_id": reversal_id
            }

        record = owned_record(
            cursor, kind, record_id, user_id
        )

        if record["status"] == "voided":
            return {
                "message": "Transaction already voided.",
                "record_id": record_id
            }

        if record["status"] != RECORDS[kind][2]:
            fail(
                "Transaction is not in a correctable state."
            )

        handlers = {
            "expense": correct_expense,
            "sale": correct_sale,
            "loan": correct_loan,
            "payment": correct_payment
        }

        handlers[kind](
            cursor, record, user_id, data.reason
        )

        return {
            "message": "Transaction voided successfully.",
            "record_id": record_id
        }
