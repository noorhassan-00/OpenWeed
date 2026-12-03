
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, ConfigDict, Field

from land import database_session, get_local_user, require_json

router = APIRouter(prefix="/api", tags=["Expenses and Inventory"])

Money = Decimal

INCOMING = {
    "opening_stock", "purchase", "harvest", "adjustment_in"
}

OUTGOING = {
    "consumption", "sale", "wastage", "adjustment_out"
}


class Model(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True
    )


class Contact(Model):
    contact_name: str = Field(min_length=1, max_length=150)
    contact_type: Literal[
        "supplier", "buyer", "commission_agent",
        "landlord", "market", "ginning_factory",
        "sugar_mill", "other"
    ] = "supplier"
    business_name: str | None = Field(None, max_length=150)
    phone: str | None = Field(None, max_length=30)
    address: str | None = Field(None, max_length=5000)
    notes: str | None = Field(None, max_length=5000)


class Expense(Model):
    token: UUID
    farm_id: int = Field(gt=0)
    plot_id: int | None = Field(None, gt=0)
    season_id: int | None = Field(None, gt=0)
    category_id: int = Field(gt=0)
    item_id: int | None = Field(None, gt=0)
    contact_id: int | None = Field(None, gt=0)
    expense_date: date
    description: str = Field(min_length=1, max_length=255)
    quantity: Decimal = Field(gt=0, max_digits=12, decimal_places=3)
    unit: str = Field(min_length=1, max_length=30)
    unit_price: Money = Field(ge=0, max_digits=12, decimal_places=4)
    payment_due_date: date | None = None
    paid_amount: Money = Field(
        Decimal("0"), ge=0, max_digits=20, decimal_places=2
    )
    payment_method: Literal[
        "cash", "bank_transfer", "mobile_wallet",
        "cheque", "other"
    ] = "cash"
    notes: str | None = Field(None, max_length=5000)


class StockItem(Model):
    farm_id: int = Field(gt=0)
    item_name: str = Field(min_length=1, max_length=150)
    inventory_type: Literal["supply", "harvested_crop"]
    category: Literal[
        "seeds", "fertilizers", "herbicides", "pesticides",
        "fuel", "equipment", "packaging", "harvested_crop",
        "other"
    ]
    base_unit: Literal["kg", "litre", "piece"]
    crop_id: int | None = Field(None, gt=0)
    minimum_stock: Decimal = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=3
    )
    storage_location: str | None = Field(None, max_length=150)
    notes: str | None = Field(None, max_length=5000)


class Purchase(Expense):
    inventory_id: int = Field(gt=0)


class Movement(Model):
    token: UUID
    inventory_id: int = Field(gt=0)
    movement_type: Literal[
        "opening_stock", "consumption", "harvest",
        "wastage", "adjustment_in", "adjustment_out"
    ]
    quantity: Decimal = Field(gt=0, max_digits=15, decimal_places=3)
    unit_cost: Money = Field(
        Decimal("0"), ge=0, max_digits=15, decimal_places=4
    )
    plot_id: int | None = Field(None, gt=0)
    season_id: int | None = Field(None, gt=0)
    notes: str | None = Field(None, max_length=5000)


class Payment(Model):
    token: UUID
    amount: Money = Field(
        gt=0, max_digits=20, decimal_places=2
    )
    payment_method: Literal[
        "cash", "bank_transfer", "mobile_wallet",
        "cheque", "other"
    ] = "cash"
    reference_number: str | None = Field(None, max_length=150)
    notes: str | None = Field(None, max_length=5000)


def fail(text, status=409):
    raise HTTPException(status_code=status, detail=text)


def one(cursor, sql, params=()):
    cursor.execute(sql, params)
    return cursor.fetchone()


def rows(cursor, sql, params=()):
    cursor.execute(sql, params)
    return cursor.fetchall()


def writer(cursor):
    user_id = get_local_user(cursor)

    # Serialize financial writes for the local profile.
    one(cursor, """
        SELECT user_id FROM users
        WHERE user_id = %s FOR UPDATE
    """, (user_id,))

    return user_id


def farm(cursor, user_id, farm_id):
    result = one(cursor, """
        SELECT farm_id FROM farms
        WHERE farm_id = %s AND user_id = %s
          AND is_active = TRUE
        FOR UPDATE
    """, (farm_id, user_id))

    if not result:
        fail("Active farm not found.", 404)


def location(cursor, farm_id, plot_id, season_id):
    if season_id and not plot_id:
        fail("Select a plot for the crop season.", 422)

    if plot_id:
        record = one(cursor, """
            SELECT plot_id FROM plots
            WHERE plot_id = %s AND farm_id = %s
              AND is_active = TRUE
            FOR UPDATE
        """, (plot_id, farm_id))

        if not record:
            fail("Invalid agricultural plot.", 422)

    if season_id:
        record = one(cursor, """
            SELECT season_id, crop_id, status
            FROM crop_seasons
            WHERE season_id = %s AND plot_id = %s
            FOR UPDATE
        """, (season_id, plot_id))

        if not record or record["status"] == "cancelled":
            fail("Invalid crop season.", 422)

        return record

    return None


def validate_contact(cursor, user_id, contact_id):
    if contact_id and not one(cursor, """
        SELECT contact_id FROM contacts
        WHERE contact_id = %s AND user_id = %s
          AND is_active = TRUE
        FOR UPDATE
    """, (contact_id, user_id)):
        fail("Contact not found.", 404)


def catalog(cursor, category_id, item_id):
    if not one(cursor, """
        SELECT category_id FROM expense_categories
        WHERE category_id = %s AND is_active = TRUE
    """, (category_id,)):
        fail("Invalid expense category.", 422)

    if item_id and not one(cursor, """
        SELECT item_id FROM expense_items
        WHERE item_id = %s AND category_id = %s
          AND is_active = TRUE
    """, (item_id, category_id)):
        fail("Invalid expense item.", 422)


def stock(cursor, user_id, inventory_id):
    record = one(cursor, """
        SELECT i.*
        FROM inventory_items i
        JOIN farms f ON f.farm_id = i.farm_id
        WHERE i.inventory_id = %s
          AND f.user_id = %s
          AND i.is_active = TRUE
          AND f.is_active = TRUE
        FOR UPDATE
    """, (inventory_id, user_id))

    if not record:
        fail("Inventory item not found.", 404)

    return record


def stock_history(cursor, inventory_id):
    return rows(cursor, """
        SELECT movement_id, movement_type, quantity,
               unit_cost, total_value, season_id
        FROM stock_movements
        WHERE inventory_id = %s
        ORDER BY movement_id
        FOR UPDATE
    """, (inventory_id,))


def balance(history, season_id=None):
    quantity = Decimal("0")
    value = Decimal("0")

    for record in history:
        if season_id is not None:
            if record["season_id"] != season_id:
                continue

        incoming = record["movement_type"] in INCOMING
        sign = 1 if incoming else -1

        quantity += sign * record["quantity"]
        value += sign * record["total_value"]

    return quantity, max(Decimal("0"), value)


def cost_for_issue(quantity, value):
    if quantity <= 0:
        return Decimal("0")

    return (value / quantity).quantize(
        Decimal("0.0001"),
        rounding=ROUND_HALF_UP
    )


def payment_record(
    cursor, user_id, expense_id, farm_id,
    contact_id, amount, method, token,
    reference=None, notes=None
):
    cursor.execute("""
        INSERT INTO payments (
            payment_uuid, user_id, farm_id,
            contact_id, payment_date,
            direction, amount, payment_method,
            reference_number, status, notes
        )
        VALUES (%s,%s,%s,%s,CURRENT_DATE,
                'paid',%s,%s,%s,'posted',%s)
    """, (
        str(token), user_id, farm_id,
        contact_id, amount, method,
        reference, notes
    ))

    payment_id = cursor.lastrowid

    cursor.execute("""
        INSERT INTO payment_allocations (
            payment_id, expense_id, allocated_amount
        )
        VALUES (%s,%s,%s)
    """, (payment_id, expense_id, amount))


def insert_expense(
    cursor, user_id, data,
    accounting_type="direct_expense"
):
    farm(cursor, user_id, data.farm_id)

    location(
        cursor, data.farm_id,
        data.plot_id, data.season_id
    )

    validate_contact(cursor, user_id, data.contact_id)
    catalog(cursor, data.category_id, data.item_id)

    today = one(
        cursor, "SELECT CURRENT_DATE AS today"
    )["today"]

    if data.expense_date > today:
        fail("Expense date cannot be in the future.", 422)

    if (
        data.payment_due_date
        and data.payment_due_date < data.expense_date
    ):
        fail("Invalid payment due date.", 422)

    total = (data.quantity * data.unit_price).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    if data.paid_amount > total:
        fail("Payment exceeds expense amount.", 422)

    cursor.execute("""
        INSERT INTO expenses (
            expense_uuid, user_id, farm_id,
            plot_id, season_id, category_id,
            item_id, contact_id, expense_date,
            description, quantity, unit, unit_price,
            accounting_type, payment_due_date, notes
        )
        VALUES (
            %s,%s,%s,%s,%s,%s,%s,%s,
            %s,%s,%s,%s,%s,%s,%s,%s
        )
    """, (
        str(data.token), user_id, data.farm_id,
        data.plot_id, data.season_id,
        data.category_id, data.item_id,
        data.contact_id, data.expense_date,
        data.description, data.quantity, data.unit,
        data.unit_price, accounting_type,
        data.payment_due_date, data.notes
    ))

    expense_id = cursor.lastrowid

    if data.paid_amount > 0:
        payment_record(
            cursor, user_id, expense_id,
            data.farm_id, data.contact_id,
            data.paid_amount, data.payment_method,
            uuid4()
        )

    return expense_id


def existing_expense(cursor, user_id, token, kind):
    record = one(cursor, """
        SELECT expense_id, accounting_type
        FROM expenses
        WHERE expense_uuid = %s AND user_id = %s
        FOR UPDATE
    """, (str(token), user_id))

    if record and record["accounting_type"] != kind:
        fail("Transaction reference already used.")

    return record


@router.get("/operations")
def operations():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        contacts = rows(cursor, """
            SELECT * FROM contacts
            WHERE user_id = %s AND is_active = TRUE
            ORDER BY contact_name
        """, (user_id,))

        categories = rows(cursor, """
            SELECT category_id, category_name
            FROM expense_categories
            WHERE is_active = TRUE
            ORDER BY category_name
        """)

        items = rows(cursor, """
            SELECT item_id, category_id,
                   item_name, default_unit
            FROM expense_items
            WHERE is_active = TRUE
            ORDER BY item_name
        """)

        expenses = rows(cursor, """
            SELECT e.*, f.farm_name, p.plot_name,
                   c.category_name, ei.item_name,
                   ct.contact_name,
                   COALESCE(b.amount_paid, 0) AS amount_paid,
                   b.outstanding_amount
            FROM expenses e
            JOIN farms f ON f.farm_id = e.farm_id
            JOIN expense_categories c
              ON c.category_id = e.category_id
            LEFT JOIN expense_items ei
              ON ei.item_id = e.item_id
            LEFT JOIN plots p ON p.plot_id = e.plot_id
            LEFT JOIN contacts ct ON ct.contact_id = e.contact_id
            LEFT JOIN expense_payment_balances b
              ON b.expense_id = e.expense_id
            WHERE e.user_id = %s
            ORDER BY e.expense_date DESC, e.expense_id DESC
        """, (user_id,))

        inventory = rows(cursor, """
            SELECT i.*, f.farm_name, c.crop_name,
                COALESCE((
                    SELECT SUM(
                        CASE WHEN m.movement_type IN (
                            'opening_stock','purchase',
                            'harvest','adjustment_in'
                        )
                        THEN m.quantity ELSE -m.quantity END
                    )
                    FROM stock_movements m
                    WHERE m.inventory_id = i.inventory_id
                ), 0) AS stock_quantity
            FROM inventory_items i
            JOIN farms f ON f.farm_id = i.farm_id
            LEFT JOIN crops c ON c.crop_id = i.crop_id
            WHERE f.user_id = %s
              AND f.is_active = TRUE
              AND i.is_active = TRUE
            ORDER BY i.item_name
        """, (user_id,))

        movements = rows(cursor, """
            SELECT m.*, i.item_name, i.base_unit,
                   f.farm_name, p.plot_name
            FROM stock_movements m
            JOIN inventory_items i
              ON i.inventory_id = m.inventory_id
            JOIN farms f ON f.farm_id = i.farm_id
            LEFT JOIN plots p ON p.plot_id = m.plot_id
            WHERE f.user_id = %s
            ORDER BY m.movement_id DESC
            LIMIT 200
        """, (user_id,))

        return {
            "contacts": contacts,
            "categories": categories,
            "items": items,
            "expenses": expenses,
            "inventory": inventory,
            "movements": movements
        }


@router.post(
    "/contacts", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_contact(data: Contact):
    with database_session() as cursor:
        user_id = writer(cursor)

        if one(cursor, """
            SELECT contact_id FROM contacts
            WHERE user_id = %s
              AND contact_name = %s
              AND contact_type = %s
              AND is_active = TRUE
            FOR UPDATE
        """, (
            user_id, data.contact_name, data.contact_type
        )):
            fail("Contact already exists.")

        cursor.execute("""
            INSERT INTO contacts (
                user_id, contact_name, contact_type,
                business_name, phone, address, notes
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s)
        """, (
            user_id, data.contact_name, data.contact_type,
            data.business_name, data.phone,
            data.address, data.notes
        ))

        return {"contact_id": cursor.lastrowid}


@router.post(
    "/expenses", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_expense(data: Expense):
    with database_session() as cursor:
        user_id = writer(cursor)

        previous = existing_expense(
            cursor, user_id, data.token, "direct_expense"
        )

        if previous:
            return previous

        expense_id = insert_expense(cursor, user_id, data)

        return {"expense_id": expense_id}


@router.post(
    "/expenses/{expense_id}/payment",
    dependencies=[Depends(require_json)]
)
def pay_expense(expense_id: int, data: Payment):
    with database_session() as cursor:
        user_id = writer(cursor)

        expense = one(cursor, """
            SELECT * FROM expenses
            WHERE expense_id = %s
              AND user_id = %s
              AND status = 'active'
            FOR UPDATE
        """, (expense_id, user_id))

        if not expense:
            fail("Active expense not found.", 404)

        previous = one(cursor, """
            SELECT p.payment_id, a.expense_id, p.amount
            FROM payments p
            JOIN payment_allocations a
              ON a.payment_id = p.payment_id
            WHERE p.payment_uuid = %s AND p.user_id = %s
            FOR UPDATE
        """, (str(data.token), user_id))

        if previous:
            if (
                previous["expense_id"] != expense_id
                or previous["amount"] != data.amount
            ):
                fail("Payment reference already used.")

            return {"payment_id": previous["payment_id"]}

        allocations = rows(cursor, """
            SELECT a.allocated_amount
            FROM payment_allocations a
            JOIN payments p ON p.payment_id = a.payment_id
            WHERE a.expense_id = %s
              AND p.status = 'posted'
              AND p.direction = 'paid'
            FOR UPDATE
        """, (expense_id,))

        paid = sum(
            (a["allocated_amount"] for a in allocations),
            Decimal("0")
        )

        if data.amount > expense["total_amount"] - paid:
            fail("Payment exceeds outstanding balance.")

        payment_record(
            cursor, user_id, expense_id,
            expense["farm_id"], expense["contact_id"],
            data.amount, data.payment_method,
            data.token, data.reference_number, data.notes
        )

        return {"message": "Payment recorded."}


@router.post(
    "/inventory", status_code=201,
    dependencies=[Depends(require_json)]
)
def create_inventory(data: StockItem):
    with database_session() as cursor:
        user_id = writer(cursor)
        farm(cursor, user_id, data.farm_id)

        if data.inventory_type == "harvested_crop":
            if (
                data.category != "harvested_crop"
                or data.base_unit != "kg"
                or not data.crop_id
            ):
                fail("Harvested crops require a crop and kg unit.", 422)

            if not one(cursor, """
                SELECT crop_id FROM crops
                WHERE crop_id = %s AND is_active = TRUE
            """, (data.crop_id,)):
                fail("Crop not found.", 404)

        elif data.category == "harvested_crop" or data.crop_id:
            fail("Invalid supply classification.", 422)

        cursor.execute("""
            INSERT INTO inventory_items (
                farm_id, crop_id, item_name,
                inventory_type, category, base_unit,
                minimum_stock, storage_location, notes
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            data.farm_id, data.crop_id, data.item_name,
            data.inventory_type, data.category,
            data.base_unit, data.minimum_stock,
            data.storage_location, data.notes
        ))

        return {"inventory_id": cursor.lastrowid}


@router.post(
    "/inventory/purchase", status_code=201,
    dependencies=[Depends(require_json)]
)
def purchase_inventory(data: Purchase):
    with database_session() as cursor:
        user_id = writer(cursor)

        previous = existing_expense(
            cursor, user_id, data.token, "inventory_purchase"
        )

        if previous:
            return previous

        item = stock(cursor, user_id, data.inventory_id)

        if (
            item["inventory_type"] != "supply"
            or item["farm_id"] != data.farm_id
            or item["base_unit"] != data.unit
            or data.plot_id is not None
            or data.season_id is not None
        ):
            fail("Purchase must match the supply and farm.", 422)

        expense_id = insert_expense(
            cursor, user_id, data, "inventory_purchase"
        )

        cursor.execute("""
            INSERT INTO stock_movements (
                movement_uuid, inventory_id, contact_id,
                expense_id, movement_type,
                quantity, unit_cost, notes
            )
            VALUES (%s,%s,%s,%s,'purchase',%s,%s,%s)
        """, (
            str(data.token), data.inventory_id,
            data.contact_id, expense_id,
            data.quantity, data.unit_price, data.notes
        ))

        return {
            "expense_id": expense_id,
            "movement_id": cursor.lastrowid
        }


@router.post(
    "/inventory/movement", status_code=201,
    dependencies=[Depends(require_json)]
)
def inventory_movement(data: Movement):
    with database_session() as cursor:
        user_id = writer(cursor)

        item = stock(cursor, user_id, data.inventory_id)

        previous = one(cursor, """
            SELECT movement_id, inventory_id, movement_type
            FROM stock_movements
            WHERE movement_uuid = %s
            FOR UPDATE
        """, (str(data.token),))

        if previous:
            if (
                previous["inventory_id"] != data.inventory_id
                or previous["movement_type"] != data.movement_type
            ):
                fail("Movement reference already used.")

            return {"movement_id": previous["movement_id"]}

        season = location(
            cursor, item["farm_id"],
            data.plot_id, data.season_id
        )

        history = stock_history(cursor, data.inventory_id)

        kind = data.movement_type
        harvested = item["inventory_type"] == "harvested_crop"

        if harvested:
            if (
                not season
                or season["crop_id"] != item["crop_id"]
                or kind not in ("harvest", "wastage", "adjustment_out")
            ):
                fail("Select the matching crop season and movement.", 422)

            available, value = balance(history, data.season_id)

        else:
            if kind == "harvest":
                fail("Harvest requires a harvested crop item.", 422)

            available, value = balance(history)

        if kind == "opening_stock" and history:
            fail("Opening stock is only allowed before other movements.")

        if kind == "consumption" and not data.plot_id:
            fail("Select the plot consuming the supplies.", 422)

        if kind == "harvest":
            if season["status"] not in ("growing", "harvested"):
                fail("Harvest requires a growing or harvested season.")

            unit_cost = Decimal("0")

        elif kind in OUTGOING:
            if data.quantity > available:
                fail("Insufficient available stock.")

            unit_cost = cost_for_issue(available, value)

        else:
            unit_cost = data.unit_cost

        if kind.startswith("adjustment") or kind == "wastage":
            if not data.notes:
                fail("Provide a reason for stock adjustment or wastage.", 422)

        cursor.execute("""
            INSERT INTO stock_movements (
                movement_uuid, inventory_id, plot_id,
                season_id, movement_type, quantity,
                unit_cost, notes
            )
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
        """, (
            str(data.token), data.inventory_id,
            data.plot_id, data.season_id, kind,
            data.quantity, unit_cost, data.notes
        ))

        return {"movement_id": cursor.lastrowid}
