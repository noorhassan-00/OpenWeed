
from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, HTTPException, Query

from land import database_session, get_local_user

router = APIRouter(prefix="/api", tags=["Financial Reports"])

ZERO = Decimal("0")


def rows(cursor, sql, parameters=()):
    cursor.execute(sql, parameters)
    return cursor.fetchall()


def one(cursor, sql, parameters=()):
    cursor.execute(sql, parameters)
    return cursor.fetchone()


def decimal(value):
    return Decimal(str(value or 0))


def rounded(value):
    return decimal(value).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def total(records, key):
    return sum(
        (decimal(record.get(key)) for record in records),
        ZERO
    )


def percentage(value, base):
    return rounded(value / base * 100) if base else None


def in_period(value, start, end):
    if not value:
        return False

    if not isinstance(value, date):
        value = date.fromisoformat(str(value)[:10])

    if hasattr(value, "date"):
        value = value.date()

    return (
        (start is None or value >= start)
        and (end is None or value <= end)
    )


@router.get("/financial-report")
def financial_report(
    farm_id: int | None = Query(None, gt=0),
    plot_id: int | None = Query(None, gt=0),
    season_id: int | None = Query(None, gt=0),
    start_date: date | None = None,
    end_date: date | None = None
):
    if start_date and end_date and start_date > end_date:
        raise HTTPException(422, "Invalid date range.")

    with database_session() as cursor:
        user_id = get_local_user(cursor)

        farms = rows(cursor, """
            SELECT farm_id, farm_name, is_active
            FROM farms
            WHERE user_id = %s
            ORDER BY farm_name
        """, (user_id,))

        plots = rows(cursor, """
            SELECT p.*, f.farm_name
            FROM plots p
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
        """, (user_id,))

        seasons = rows(cursor, """
            SELECT cs.*, c.crop_name,
                   p.farm_id, p.plot_name
            FROM crop_seasons cs
            JOIN crops c ON c.crop_id = cs.crop_id
            JOIN plots p ON p.plot_id = cs.plot_id
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
        """, (user_id,))

        farm_map = {f["farm_id"]: f for f in farms}
        plot_map = {p["plot_id"]: p for p in plots}
        season_map = {s["season_id"]: s for s in seasons}

        if farm_id and farm_id not in farm_map:
            raise HTTPException(404, "Farm not found.")

        if season_id:
            season = season_map.get(season_id)

            if not season:
                raise HTTPException(404, "Season not found.")

            if plot_id and plot_id != season["plot_id"]:
                raise HTTPException(422, "Invalid season selection.")

            plot_id = season["plot_id"]

        if plot_id:
            plot = plot_map.get(plot_id)

            if not plot:
                raise HTTPException(404, "Plot not found.")

            if farm_id and farm_id != plot["farm_id"]:
                raise HTTPException(422, "Invalid farm selection.")

            farm_id = plot["farm_id"]

        def matches(record, date_key=None):
            if farm_id and record.get("farm_id") != farm_id:
                return False

            if plot_id and record.get("plot_id") != plot_id:
                return False

            if season_id and record.get("season_id") != season_id:
                return False

            if date_key and not in_period(
                record.get(date_key), start_date, end_date
            ):
                return False

            return True

        expenses = rows(cursor, """
            SELECT e.expense_id, e.farm_id,
                   e.plot_id, e.season_id,
                   e.expense_date, e.description,
                   e.total_amount, e.accounting_type,
                   c.category_name
            FROM expenses e
            JOIN expense_categories c
              ON c.category_id = e.category_id
            WHERE e.user_id = %s
              AND e.status = 'active'
        """, (user_id,))

        movements = rows(cursor, """
            SELECT m.movement_id, m.plot_id, m.season_id,
                   DATE(m.movement_date) AS movement_date,
                   m.movement_type, m.quantity,
                   m.total_value, i.farm_id,
                   i.inventory_type, i.category,
                   i.base_unit, i.item_name
            FROM stock_movements m
            JOIN inventory_items i
              ON i.inventory_id = m.inventory_id
            JOIN farms f ON f.farm_id = i.farm_id
            WHERE f.user_id = %s
        """, (user_id,))

        sale_lines = rows(cursor, """
            SELECT si.sale_item_id, si.sale_id,
                   si.plot_id, si.season_id,
                   si.quantity_kg, si.gross_amount,
                   s.farm_id, s.sale_date,
                   s.invoice_number, st.net_amount,
                   st.total_deductions,
                   st.gross_amount AS invoice_gross
            FROM sale_items si
            JOIN sales s ON s.sale_id = si.sale_id
            JOIN sale_totals st
              ON st.sale_id = s.sale_id
            WHERE s.user_id = %s
              AND s.status = 'posted'
            ORDER BY si.sale_id, si.sale_item_id
        """, (user_id,))

        grouped_sales = defaultdict(list)

        for line in sale_lines:
            grouped_sales[line["sale_id"]].append(line)

        # Allocate invoice deductions across its lines,
        # preserving the exact invoice net total.
        for lines in grouped_sales.values():
            remaining = decimal(lines[0]["total_deductions"])

            for index, line in enumerate(lines):
                gross = decimal(line["gross_amount"])

                if index == len(lines) - 1:
                    deduction = remaining
                else:
                    invoice_gross = decimal(line["invoice_gross"])

                    deduction = rounded(
                        decimal(line["total_deductions"])
                        * gross / invoice_gross
                    ) if invoice_gross else ZERO

                    deduction = min(remaining, gross, deduction)

                line["allocated_deductions"] = deduction
                line["net_revenue"] = gross - deduction

                remaining -= deduction

        selected_expenses = [
            e for e in expenses
            if matches(e, "expense_date")
        ]

        selected_movements = [
            m for m in movements
            if matches(m, "movement_date")
        ]

        selected_sales = [
            s for s in sale_lines
            if matches(s, "sale_date")
        ]

        monthly = defaultdict(lambda: {
            "revenue": ZERO, "cost": ZERO
        })

        categories = defaultdict(lambda: ZERO)

        groups = defaultdict(lambda: {
            "revenue": ZERO,
            "cost": ZERO,
            "sold_kg": ZERO,
            "harvested_kg": ZERO
        })

        def group_key(record):
            return (
                record["farm_id"],
                record.get("plot_id"),
                record.get("season_id")
            )

        def add_cost(record, amount, category, date_key):
            month = str(record[date_key])[:7]

            monthly[month]["cost"] += amount
            categories[category] += amount
            groups[group_key(record)]["cost"] += amount

        for expense in selected_expenses:
            if expense["accounting_type"] == "direct_expense":
                add_cost(
                    expense,
                    decimal(expense["total_amount"]),
                    expense["category_name"],
                    "expense_date"
                )

        for movement in selected_movements:
            if (
                movement["inventory_type"] == "supply"
                and movement["movement_type"] in (
                    "consumption", "wastage"
                )
            ):
                add_cost(
                    movement,
                    decimal(movement["total_value"]),
                    "Supply " + movement["movement_type"],
                    "movement_date"
                )

            if movement["movement_type"] == "harvest":
                groups[group_key(movement)]["harvested_kg"] += (
                    decimal(movement["quantity"])
                )

        for sale in selected_sales:
            revenue = decimal(sale["net_revenue"])
            month = str(sale["sale_date"])[:7]

            monthly[month]["revenue"] += revenue

            group = groups[group_key(sale)]
            group["revenue"] += revenue
            group["sold_kg"] += decimal(sale["quantity_kg"])

        revenue = total(selected_sales, "net_revenue")
        gross = total(selected_sales, "gross_amount")
        cost = sum(categories.values(), ZERO)
        profit = revenue - cost

        purchases = total([
            e for e in selected_expenses
            if e["accounting_type"] == "inventory_purchase"
        ], "total_amount")

        capital_assets = total([
            e for e in selected_expenses
            if e["accounting_type"] == "capital_asset"
        ], "total_amount")

        breakdown = []

        for (fid, pid, sid), group in groups.items():
            season = season_map.get(sid, {})
            plot = plot_map.get(pid, {})

            group_profit = group["revenue"] - group["cost"]
            area = decimal(season.get("cultivated_area_acres"))
            harvested = group["harvested_kg"]

            breakdown.append({
                "farm_name": farm_map[fid]["farm_name"],
                "plot_name": plot.get("plot_name", "Farm level"),
                "season_name": season.get(
                    "season_name", "Unallocated season"
                ),
                "crop_name": season.get("crop_name", "Unallocated"),
                "season_area_acres": area or None,
                **group,
                "profit": group_profit,
                "margin": percentage(
                    group_profit, group["revenue"]
                ),
                "profit_per_acre": (
                    rounded(group_profit / area) if area else None
                ),
                "period_cost_per_harvested_kg": (
                    rounded(group["cost"] / harvested)
                    if harvested else None
                )
            })

        # Cash flow is only available at farm level.
        # Payments are not directly allocated to individual
        # plots or seasons in the current schema.

        cash_flow = None

        if not plot_id and not season_id:
            payments = rows(cursor, """
                SELECT farm_id, payment_date,
                       direction, amount
                FROM payments
                WHERE user_id = %s
                  AND status = 'posted'
            """, (user_id,))

            loans = rows(cursor, """
                SELECT farm_id, loan_date,
                       loan_type, principal_amount
                FROM loans
                WHERE user_id = %s
                  AND status = 'posted'
            """, (user_id,))

            payments = [
                p for p in payments
                if matches(p, "payment_date")
            ]

            loans = [
                l for l in loans
                if matches(l, "loan_date")
            ]

            received = total([
                p for p in payments
                if p["direction"] == "received"
            ], "amount")

            paid = total([
                p for p in payments
                if p["direction"] == "paid"
            ], "amount")

            borrowed = total([
                l for l in loans
                if l["loan_type"] == "borrowed"
            ], "principal_amount")

            lent = total([
                l for l in loans
                if l["loan_type"] == "lent"
            ], "principal_amount")

            cash_flow = {
                "payments_received": received,
                "payments_made": paid,
                "loan_principal_received": borrowed,
                "loan_principal_lent": lent,
                "cash_in": received + borrowed,
                "cash_out": paid + lent,
                "net_cash_flow": received + borrowed - paid - lent
            }

        return {
            "filters": {
                "farm_id": farm_id,
                "plot_id": plot_id,
                "season_id": season_id,
                "start_date": start_date,
                "end_date": end_date
            },
            "summary": {
                "gross_revenue": gross,
                "deductions": gross - revenue,
                "net_revenue": revenue,
                "operating_cost": cost,
                "recorded_profit": profit,
                "profit_margin": percentage(profit, revenue),
                "inventory_purchases": purchases,
                "capital_asset_purchases": capital_assets,
                "sold_kg": total(selected_sales, "quantity_kg")
            },
            "monthly": [
                {
                    "month": month,
                    **values,
                    "profit": values["revenue"] - values["cost"]
                }
                for month, values in sorted(monthly.items())
            ],
            "cost_categories": [
                {"category": name, "amount": value}
                for name, value in sorted(
                    categories.items(),
                    key=lambda item: item[1],
                    reverse=True
                )
            ],
            "breakdown": breakdown,
            "cash_flow": cash_flow,
            "options": {
                "farms": farms,
                "plots": plots,
                "seasons": seasons
            }
        }


@router.get("/farm-dashboard")
def farm_dashboard():
    with database_session() as cursor:
        user_id = get_local_user(cursor)

        land = one(cursor, """
            SELECT COUNT(*) AS plot_count,
                   COALESCE(SUM(p.area_acres), 0) AS total_area,
                   COALESCE(SUM(CASE
                       WHEN p.ownership_type = 'owned'
                       THEN p.area_acres ELSE 0 END), 0) AS owned_area,
                   COALESCE(SUM(CASE
                       WHEN p.ownership_type = 'leased'
                       THEN p.area_acres ELSE 0 END), 0) AS leased_area
            FROM plots p
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
              AND f.is_active = TRUE
              AND p.is_active = TRUE
        """, (user_id,))

        farm_count = one(cursor, """
            SELECT COUNT(*) AS total
            FROM farms
            WHERE user_id = %s AND is_active = TRUE
        """, (user_id,))["total"]

        crops = rows(cursor, """
            SELECT c.crop_name, COUNT(*) AS seasons,
                   SUM(cs.cultivated_area_acres) AS acres
            FROM crop_seasons cs
            JOIN crops c ON c.crop_id = cs.crop_id
            JOIN plots p ON p.plot_id = cs.plot_id
            JOIN farms f ON f.farm_id = p.farm_id
            WHERE f.user_id = %s
              AND p.is_active = TRUE
              AND f.is_active = TRUE
              AND cs.status = 'growing'
            GROUP BY c.crop_name
            ORDER BY acres DESC
        """, (user_id,))

        cultivated = total(crops, "acres")

        land.update({
            "farm_count": farm_count,
            "cultivated_area": cultivated,
            "uncultivated_area": max(
                ZERO,
                decimal(land["total_area"]) - cultivated
            ),
            "growing_seasons": sum(
                c["seasons"] for c in crops
            )
        })

        ledger = rows(cursor, """
            SELECT l.*, c.contact_name
            FROM ledger_payment_status l
            LEFT JOIN contacts c
              ON c.contact_id = l.contact_id
            WHERE l.user_id = %s
        """, (user_id,))

        receivables = [
            l for l in ledger
            if l["balance_type"] == "receivable"
            and decimal(l["outstanding_amount"]) > 0
        ]

        payables = [
            l for l in ledger
            if l["balance_type"] == "payable"
            and decimal(l["outstanding_amount"]) > 0
        ]

        loans = rows(cursor, """
            SELECT loan_type, outstanding_amount
            FROM loan_payment_balances
            WHERE user_id = %s
        """, (user_id,))

        inventory = rows(cursor, """
            SELECT b.*, f.farm_name
            FROM inventory_balances b
            JOIN inventory_items i
              ON i.inventory_id = b.inventory_id
            JOIN farms f ON f.farm_id = b.farm_id
            WHERE f.user_id = %s
              AND f.is_active = TRUE
              AND i.is_active = TRUE
        """, (user_id,))

        low_stock = [
            i for i in inventory
            if i["inventory_type"] == "supply"
            and decimal(i["current_stock"]) <= decimal(i["minimum_stock"])
        ]

        scan_totals = one(cursor, """
            SELECT COUNT(DISTINCT s.scan_id) AS scans,
                   COUNT(d.detection_id) AS detections,
                   COALESCE(SUM(
                       d.plant_class = 'weed'
                   ), 0) AS weed_detections
            FROM scan_sessions ss
            JOIN scans s ON s.session_id = ss.session_id
            LEFT JOIN detections d ON d.scan_id = s.scan_id
            WHERE ss.user_id = %s
        """, (user_id,))

        detection_months = rows(cursor, """
            SELECT DATE_FORMAT(s.scanned_at, '%Y-%m') AS month,
                   COUNT(DISTINCT s.scan_id) AS scans,
                   COALESCE(SUM(
                       d.plant_class = 'weed'
                   ), 0) AS weeds
            FROM scan_sessions ss
            JOIN scans s ON s.session_id = ss.session_id
            LEFT JOIN detections d ON d.scan_id = s.scan_id
            WHERE ss.user_id = %s
            GROUP BY month
            ORDER BY month
        """, (user_id,))

        treatments = rows(cursor, """
            SELECT status, COUNT(*) AS total,
                   COALESCE(SUM(total_cost), 0) AS recorded_cost
            FROM treatments
            WHERE user_id = %s
            GROUP BY status
        """, (user_id,))

        tasks = rows(cursor, """
            SELECT task_id, title, due_date,
                   priority, deadline_status
            FROM task_deadlines
            WHERE user_id = %s
              AND deadline_status IN (
                  'overdue', 'due_today', 'upcoming'
              )
            ORDER BY due_date
            LIMIT 20
        """, (user_id,))

        recent = rows(cursor, """
            SELECT 'Expense' AS record_type,
                   expense_date AS record_date,
                   description,
                   total_amount AS amount
            FROM expenses
            WHERE user_id = %s AND status = 'active'

            UNION ALL

            SELECT 'Sale', sale_date,
                   invoice_number, net_amount
            FROM sale_totals
            WHERE user_id = %s AND status = 'posted'

            UNION ALL

            SELECT 'Loan', loan_date,
                   COALESCE(purpose, loan_type),
                   principal_amount
            FROM loans
            WHERE user_id = %s AND status = 'posted'

            ORDER BY record_date DESC
            LIMIT 12
        """, (user_id, user_id, user_id))

        overdue = [
            l for l in ledger
            if l["payment_status"] == "overdue"
        ]

        return {
            "land": land,
            "crops": crops,
            "balances": {
                "receivables": total(
                    receivables, "outstanding_amount"
                ),
                "payables": total(
                    payables, "outstanding_amount"
                ),
                "borrowed_loans": total([
                    l for l in loans
                    if l["loan_type"] == "borrowed"
                ], "outstanding_amount"),
                "lent_loans": total([
                    l for l in loans
                    if l["loan_type"] == "lent"
                ], "outstanding_amount"),
                "overdue_records": len(overdue)
            },
            "inventory_count": len(inventory),
            "harvested_kg": total([
                i for i in inventory
                if i["inventory_type"] == "harvested_crop"
            ], "current_stock"),
            "low_stock": low_stock,
            "scans": scan_totals,
            "detection_months": detection_months,
            "treatments": treatments,
            "tasks": tasks,
            "recent_transactions": recent
        }
