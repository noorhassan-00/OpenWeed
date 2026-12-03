
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends
from pydantic import Field

from land import database_session, get_local_user, require_json

from operations import (
    Model, Payment, writer, farm, location,
    validate_contact, stock, stock_history,
    balance, cost_for_issue, one, rows, fail
)

router = APIRouter(prefix="/api", tags=["Trading and Ledger"])

ZERO = Decimal("0")

METHOD = Literal[
    "cash", "bank_transfer", "mobile_wallet",
    "cheque", "other"
]


class Sale(Model):
    token: UUID
    farm_id: int = Field(gt=0)
    buyer_id: int = Field(gt=0)
    inventory_id: int = Field(gt=0)
    plot_id: int = Field(gt=0)
    season_id: int = Field(gt=0)

    invoice_number: str = Field(min_length=1, max_length=100)
    sale_date: date
    payment_due_date: date | None = None

    quantity: Decimal = Field(
        gt=0, max_digits=15, decimal_places=3
    )

    unit: Literal["kg", "tonne"] = "kg"

    unit_price: Decimal = Field(
        ge=0, max_digits=15, decimal_places=4
    )

    commission: Decimal = Field(
        ZERO, ge=0, max_digits=15, decimal_places=2
    )

    transport_deduction: Decimal = Field(
        ZERO, ge=0, max_digits=15, decimal_places=2
    )

    other_deductions: Decimal = Field(
        ZERO, ge=0, max_digits=15, decimal_places=2
    )

    received_amount: Decimal = Field(
        ZERO, ge=0, max_digits=28, decimal_places=2
    )

    payment_method: METHOD = "cash"

    deduction_notes: str | None = Field(None, max_length=5000)
    notes: str | None = Field(None, max_length=5000)


class Loan(Model):
    token: UUID
    farm_id: int = Field(gt=0)
    contact_id: int = Field(gt=0)
    loan_type: Literal["borrowed", "lent"]

    principal_amount: Decimal = Field(
        gt=0, max_digits=20, decimal_places=2
    )

    loan_date: date
    due_date: date | None = None

    purpose: str | None = Field(None, max_length=255)
    notes: str | None = Field(None, max_length=5000)


def validate_dates(cursor, transaction_date, due_date):
    today = one(
        cursor, "SELECT CURRENT_DATE AS today"
    )["today"]

    if transaction_date > today:
        fail("Transaction date cannot be in the future.", 422)

    if due_date and due_date < transaction_date:
        fail("Due date cannot precede the transaction.", 422)


def rounded(value):
    return value.quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def record_payment(
    cursor, user_id, record_type, record_id,
    farm_id, contact_id, direction,
    amount, method, token, reference=None, notes=None
):
    columns = {
        "sale": "sale_id",
        "loan": "loan_id"
    }

    column = columns[record_type]

    cursor.execute("""
        INSERT INTO payments (
            payment_uuid, user_id, farm_id, contact_id,
            payment_date, direction, amount,
            payment_method, reference_number, status, notes
        )
        VALUES (
            %s,%s,%s,%s,CURRENT_DATE,
            %s,%s,%s,%s,'posted',%s
        )
    """, (
        str(token), user_id, farm_id, contact_id,
        direction, amount, method, reference, notes
    ))

    payment_id = cursor.lastrowid

    cursor.execute(f"""
        INSERT INTO payment_allocations (
            payment_id, {column}, allocated_amount
        )
        VALUES (%s,%s,%s)
    """, (payment_id, record_id, amount))

    return payment_id


@router.post(
    "/sales", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_sale(data: Sale):
    with database_session() as cursor:
        user_id = writer(cursor)

        previous = one(cursor, """
            SELECT sale_id FROM sales
            WHERE sale_uuid = %s AND user_id = %s
            FOR UPDATE
        """, (str(data.token), user_id))

        if previous:
            return previous

        farm(cursor, user_id, data.farm_id)
        validate_contact(cursor, user_id, data.buyer_id)

        buyer = one(cursor, """
            SELECT contact_type FROM contacts
            WHERE contact_id = %s
        """, (data.buyer_id,))

        if buyer["contact_type"] not in (
            "buyer", "commission_agent", "market",
            "ginning_factory", "sugar_mill", "other"
        ):
            fail("Select an eligible buyer.", 422)

        validate_dates(
            cursor, data.sale_date, data.payment_due_date
        )

        item = stock(
            cursor, user_id, data.inventory_id
        )

        if (
            item["inventory_type"] != "harvested_crop"
            or item["farm_id"] != data.farm_id
        ):
            fail("Select harvested stock from the same farm.", 422)

        season = location(
            cursor, data.farm_id,
            data.plot_id, data.season_id
        )

        if season["crop_id"] != item["crop_id"]:
            fail("Stock does not match the crop season.", 422)

        kg = data.quantity * (
            1000 if data.unit == "tonne" else 1
        )

        if kg > Decimal("999999999999.999"):
            fail("Stock quantity is too large.", 422)

        history = stock_history(
            cursor, data.inventory_id
        )

        available, value = balance(
            history, data.season_id
        )

        if kg > available:
            fail("Insufficient harvested stock for this season.")

        gross = rounded(data.quantity * data.unit_price)

        deductions = (
            data.commission
            + data.transport_deduction
            + data.other_deductions
        )

        net = gross - deductions

        if net < 0:
            fail("Deductions exceed gross revenue.", 422)

        if data.received_amount > net:
            fail("Received amount exceeds net revenue.", 422)

        cursor.execute("""
            INSERT INTO sales (
                sale_uuid, user_id, farm_id, buyer_id,
                invoice_number, sale_date, payment_due_date,
                commission, transport_deduction,
                other_deductions, deduction_notes,
                status, notes
            )
            VALUES (
                %s,%s,%s,%s,%s,%s,%s,
                %s,%s,%s,%s,'posted',%s
            )
        """, (
            str(data.token), user_id,
            data.farm_id, data.buyer_id,
            data.invoice_number, data.sale_date,
            data.payment_due_date, data.commission,
            data.transport_deduction,
            data.other_deductions,
            data.deduction_notes, data.notes
        ))

        sale_id = cursor.lastrowid

        cursor.execute("""
            INSERT INTO stock_movements (
                movement_uuid, inventory_id,
                plot_id, season_id, contact_id,
                movement_type, quantity, unit_cost, notes
            )
            VALUES (%s,%s,%s,%s,%s,'sale',%s,%s,%s)
        """, (
            str(uuid4()), data.inventory_id,
            data.plot_id, data.season_id, data.buyer_id,
            kg, cost_for_issue(available, value),
            f"Sale invoice: {data.invoice_number}"
        ))

        movement_id = cursor.lastrowid

        cursor.execute("""
            INSERT INTO sale_items (
                sale_id, inventory_id, plot_id, season_id,
                stock_movement_id, quantity, unit, unit_price
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            sale_id, data.inventory_id,
            data.plot_id, data.season_id,
            movement_id, data.quantity,
            data.unit, data.unit_price
        ))

        if data.received_amount > 0:
            record_payment(
                cursor, user_id, "sale", sale_id,
                data.farm_id, data.buyer_id,
                "received", data.received_amount,
                data.payment_method, uuid4()
            )

        return {
            "sale_id": sale_id,
            "net_amount": net
        }


@router.post(
    "/loans", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_loan(data: Loan):
    with database_session() as cursor:
        user_id = writer(cursor)

        previous = one(cursor, """
            SELECT loan_id FROM loans
            WHERE loan_uuid = %s AND user_id = %s
            FOR UPDATE
        """, (str(data.token), user_id))

        if previous:
            return previous

        farm(cursor, user_id, data.farm_id)

        validate_contact(
            cursor, user_id, data.contact_id
        )

        validate_dates(
            cursor, data.loan_date, data.due_date
        )

        cursor.execute("""
            INSERT INTO loans (
                loan_uuid, user_id, farm_id, contact_id,
                loan_type, principal_amount, loan_date,
                due_date, purpose, status, notes
            )
            VALUES (
                %s,%s,%s,%s,%s,%s,%s,%s,%s,'posted',%s
            )
        """, (
            str(data.token), user_id, data.farm_id,
            data.contact_id, data.loan_type,
            data.principal_amount, data.loan_date,
            data.due_date, data.purpose, data.notes
        ))

        return {"loan_id": cursor.lastrowid}


@router.post(
    "/business/{kind}/{record_id}/payment",
    dependencies=[Depends(require_json)]
)
def settle(
    kind: Literal["sale", "loan"],
    record_id: int,
    data: Payment
):
    with database_session() as cursor:
        user_id = writer(cursor)

        if kind == "sale":
            record = one(cursor, """
                SELECT sale_id, farm_id, buyer_id AS contact_id
                FROM sales
                WHERE sale_id = %s AND user_id = %s
                  AND status = 'posted'
                FOR UPDATE
            """, (record_id, user_id))

            direction = "received"
            column = "sale_id"

        else:
            record = one(cursor, """
                SELECT loan_id, farm_id, contact_id, loan_type
                FROM loans
                WHERE loan_id = %s AND user_id = %s
                  AND status = 'posted'
                FOR UPDATE
            """, (record_id, user_id))

            direction = (
                "paid"
                if record and record["loan_type"] == "borrowed"
                else "received"
            )

            column = "loan_id"

        if not record:
            fail("Financial record not found.", 404)

        previous = one(cursor, f"""
            SELECT p.payment_id, p.amount,
                   a.{column} AS target_id
            FROM payments p
            JOIN payment_allocations a
              ON a.payment_id = p.payment_id
            WHERE p.payment_uuid = %s AND p.user_id = %s
            FOR UPDATE
        """, (str(data.token), user_id))

        if previous:
            if (
                previous["target_id"] != record_id
                or previous["amount"] != data.amount
            ):
                fail("Payment reference already used.")

            return {"payment_id": previous["payment_id"]}

        ledger = one(cursor, """
            SELECT outstanding_amount
            FROM financial_ledger
            WHERE user_id = %s
              AND source_type = %s
              AND source_id = %s
        """, (user_id, kind, record_id))

        if (
            not ledger
            or data.amount > ledger["outstanding_amount"]
        ):
            fail("Payment exceeds outstanding balance.")

        payment_id = record_payment(
            cursor, user_id, kind, record_id,
            record["farm_id"], record["contact_id"],
            direction, data.amount, data.payment_method,
            data.token, data.reference_number, data.notes
        )

        return {"payment_id": payment_id}


@router.get("/business")
def business_records():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        sales = rows(cursor, """
            SELECT st.*, f.farm_name,
                   c.contact_name AS buyer_name,
                   b.amount_received, b.outstanding_amount,
                   s.notes, s.deduction_notes
            FROM sale_totals st
            JOIN sales s ON s.sale_id = st.sale_id
            JOIN farms f ON f.farm_id = st.farm_id
            JOIN contacts c ON c.contact_id = st.buyer_id
            LEFT JOIN sale_payment_balances b
              ON b.sale_id = st.sale_id
            WHERE st.user_id = %s
            ORDER BY st.sale_date DESC, st.sale_id DESC
        """, (user_id,))

        items = rows(cursor, """
            SELECT si.*, i.item_name, p.plot_name,
                   cs.season_name
            FROM sale_items si
            JOIN sales s ON s.sale_id = si.sale_id
            JOIN inventory_items i
              ON i.inventory_id = si.inventory_id
            LEFT JOIN plots p ON p.plot_id = si.plot_id
            LEFT JOIN crop_seasons cs
              ON cs.season_id = si.season_id
            WHERE s.user_id = %s
        """, (user_id,))

        loans = rows(cursor, """
            SELECT l.*, f.farm_name, c.contact_name
            FROM loan_payment_balances l
            JOIN farms f ON f.farm_id = l.farm_id
            JOIN contacts c ON c.contact_id = l.contact_id
            WHERE l.user_id = %s
            ORDER BY l.loan_date DESC, l.loan_id DESC
        """, (user_id,))

        ledger = rows(cursor, """
            SELECT l.*, f.farm_name, c.contact_name,
                CASE l.source_type
                    WHEN 'sale' THEN s.invoice_number
                    WHEN 'expense' THEN e.description
                    WHEN 'loan' THEN COALESCE(
                        ln.purpose, ln.loan_type
                    )
                END AS description
            FROM ledger_payment_status l
            JOIN farms f ON f.farm_id = l.farm_id
            LEFT JOIN contacts c
              ON c.contact_id = l.contact_id
            LEFT JOIN sales s
              ON l.source_type = 'sale'
              AND s.sale_id = l.source_id
            LEFT JOIN expenses e
              ON l.source_type = 'expense'
              AND e.expense_id = l.source_id
            LEFT JOIN loans ln
              ON l.source_type = 'loan'
              AND ln.loan_id = l.source_id
            WHERE l.user_id = %s
            ORDER BY l.transaction_date DESC, l.source_id DESC
        """, (user_id,))

        payments = rows(cursor, """
            SELECT p.payment_id, p.payment_date,
                   p.direction, p.amount, p.payment_method,
                   p.reference_number, p.status, p.notes,
                   a.expense_id, a.sale_id, a.loan_id,
                   a.allocated_amount,
                   c.contact_name
            FROM payments p
            JOIN payment_allocations a
              ON a.payment_id = p.payment_id
            LEFT JOIN contacts c
              ON c.contact_id = p.contact_id
            WHERE p.user_id = %s
              AND p.status = 'posted'
            ORDER BY p.payment_date DESC, p.payment_id DESC
        """, (user_id,))

        return {
            "sales": sales,
            "sale_items": items,
            "loans": loans,
            "ledger": ledger,
            "payments": payments
        }
