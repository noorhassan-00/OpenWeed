
"""OpenWeed API security and regression smoke tests."""

import json
import getpass

from decimal import Decimal
from http.cookiejar import CookieJar
from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.error import HTTPError, URLError

BASE = "http://127.0.0.1:8000/api"
ORIGIN = "http://127.0.0.1:8081"

anonymous = build_opener()
authenticated = build_opener(
    HTTPCookieProcessor(CookieJar())
)

passed = 0
failed = 0
skipped = 0


def check(name, condition):
    global passed, failed

    if condition:
        passed += 1
        print(f"[PASS] {name}")
    else:
        failed += 1
        print(f"[FAIL] {name}")


def skip(name):
    global skipped

    skipped += 1
    print(f"[SKIP] {name}")


def request(path, client=anonymous, payload=None, origin=ORIGIN):
    headers = {"Origin": origin}
    body = None

    if payload is not None:
        body = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = Request(
        BASE + path,
        data=body,
        headers=headers,
        method="POST" if body is not None else "GET"
    )

    try:
        with client.open(req, timeout=20) as response:
            raw = response.read()

            if "application/json" in response.headers.get(
                "Content-Type", ""
            ):
                return response.status, json.loads(raw)

            return response.status, raw

    except HTTPError as error:
        return error.code, None

    except (URLError, TimeoutError):
        return 0, None


def decimal(value):
    return Decimal(str(value or 0))


def test_security():
    print("\n--- SECURITY TESTS ---")

    status, data = request("/health")

    check(
        "Backend and MySQL connected",
        status == 200 and
        isinstance(data, dict) and
        data.get("database") == "connected"
    )

    status, data = request("/auth/session")

    check(
        "Anonymous session is unauthenticated",
        status == 200 and
        isinstance(data, dict) and
        not data.get("authenticated")
    )

    private_endpoints = [
        "/farms",
        "/plots",
        "/crops",
        "/seasons",
        "/leases",
        "/land/archived",
        "/scans",
        "/treatments",
        "/operations",
        "/business",
        "/financial-report",
        "/farm-dashboard",
        "/tasks",
        "/task-notifications",
        "/settings",
        "/scans/1/image/processed"
    ]

    for endpoint in private_endpoints:
        status, _ = request(endpoint)

        check(
            f"Anonymous access blocked: {endpoint}",
            status == 401
        )

    status, _ = request("/farms", payload={})

    check(
        "Unauthorized write blocked",
        status == 401
    )

    status, _ = request(
        "/health",
        origin="https://untrusted.example"
    )

    check(
        "Untrusted origin blocked",
        status == 403
    )


def login():
    print("\n--- AUTHENTICATION ---")

    password = getpass.getpass(
        "Enter your OpenWeed account password: "
    )

    status, data = request(
        "/auth/login",
        authenticated,
        {"password": password}
    )

    del password

    success = (
        status == 200 and
        isinstance(data, dict) and
        data.get("authenticated")
    )

    check(f"Account login (HTTP {status})", success)

    return success


def test_endpoints():
    print("\n--- MANAGEMENT API TESTS ---")

    endpoints = {
        "/farms": ["farms"],
        "/plots": ["plots"],
        "/crops": ["crops"],
        "/seasons": ["seasons"],
        "/leases": ["leases"],
        "/scans": ["scans", "has_more"],
        "/treatments": ["treatments"],
        "/operations": [
            "expenses", "inventory",
            "contacts", "movements"
        ],
        "/business": [
            "sales", "loans", "ledger", "payments"
        ],
        "/financial-report": [
            "summary", "monthly", "cash_flow"
        ],
        "/farm-dashboard": [
            "land", "balances", "scans", "low_stock"
        ],
        "/tasks": [
            "tasks", "financial_reminders",
            "lease_reminders"
        ],
        "/settings": ["profile", "preferences"]
    }

    results = {}

    for endpoint, keys in endpoints.items():
        status, data = request(endpoint, authenticated)

        valid = (
            status == 200
            and isinstance(data, dict)
            and all(key in data for key in keys)
        )

        check(f"{endpoint} (HTTP {status})", valid)

        if valid:
            results[endpoint] = data

    return results


def test_financial_records(results):
    print("\n--- FINANCIAL INTEGRITY ---")

    operations = results.get("/operations")
    business = results.get("/business")
    financial = results.get("/financial-report")

    if operations is not None:
        inventory = operations["inventory"]

        if inventory:
            check(
                "Inventory balances are non-negative",
                all(
                    decimal(item["stock_quantity"]) >= 0
                    for item in inventory
                )
            )
        else:
            skip("Inventory integrity: no inventory items")

        expenses = [
            e for e in operations["expenses"]
            if e["status"] == "active"
        ]

        if expenses:
            check(
                "Expense payment calculations",
                all(
                    decimal(e["total_amount"])
                    - decimal(e["amount_paid"])
                    == decimal(e["outstanding_amount"])
                    and decimal(e["outstanding_amount"]) >= 0
                    for e in expenses
                )
            )
        else:
            skip("Expense calculations: no active expenses")

    if business is not None:
        sales = [
            s for s in business["sales"]
            if s["status"] == "posted"
        ]

        if sales:
            check(
                "Sales deductions calculated correctly",
                all(
                    decimal(s["gross_amount"])
                    - decimal(s["total_deductions"])
                    == decimal(s["net_amount"])
                    for s in sales
                )
            )

            check(
                "Sales payment balances",
                all(
                    decimal(s["net_amount"])
                    - decimal(s["amount_received"])
                    == decimal(s["outstanding_amount"])
                    and decimal(s["outstanding_amount"]) >= 0
                    for s in sales
                )
            )
        else:
            skip("Sales calculations: no posted sales")

        loans = business["loans"]

        if loans:
            check(
                "Loan principal balances",
                all(
                    decimal(l["principal_amount"])
                    - decimal(l["repaid_amount"])
                    == decimal(l["outstanding_amount"])
                    and decimal(l["outstanding_amount"]) >= 0
                    for l in loans
                )
            )
        else:
            skip("Loan calculations: no posted loans")

        ledger = business["ledger"]

        if ledger:
            check(
                "Ledger balances calculated correctly",
                all(
                    decimal(r["original_amount"])
                    - decimal(r["settled_amount"])
                    == decimal(r["outstanding_amount"])
                    and decimal(r["outstanding_amount"]) >= 0
                    for r in ledger
                )
            )
        else:
            skip("Ledger integrity: no financial records")

    if financial is not None:
        summary = financial["summary"]

        check(
            "Net revenue calculation",
            decimal(summary["gross_revenue"])
            - decimal(summary["deductions"])
            == decimal(summary["net_revenue"])
        )

        check(
            "Operating profit calculation",
            decimal(summary["net_revenue"])
            - decimal(summary["operating_cost"])
            == decimal(summary["recorded_profit"])
        )

        cash = financial.get("cash_flow")

        if cash:
            check(
                "Cash flow calculation",
                decimal(cash["cash_in"])
                - decimal(cash["cash_out"])
                == decimal(cash["net_cash_flow"])
            )

        if business is not None:
            sale_revenue = sum(
                (
                    decimal(s["net_amount"])
                    for s in business["sales"]
                    if s["status"] == "posted"
                ),
                Decimal("0")
            )

            check(
                "Financial report matches posted sales",
                sale_revenue == decimal(summary["net_revenue"])
            )


def test_saved_images(results):
    print("\n--- DETECTION STORAGE ---")

    history = results.get("/scans", {}).get("scans", [])

    if not history:
        skip("Saved scan images: no saved scans")
        return

    for scan in history[:3]:
        scan_id = scan["scan_id"]

        status, data = request(
            f"/scans/{scan_id}",
            authenticated
        )

        check(
            f"Scan {scan_id} metadata",
            status == 200
            and isinstance(data, dict)
            and "detections" in data
        )

        for variant in ["original", "processed"]:
            status, data = request(
                f"/scans/{scan_id}/image/{variant}",
                authenticated
            )

            check(
                f"Scan {scan_id} {variant} image",
                status == 200
                and isinstance(data, bytes)
                and data.startswith(b"\xff\xd8\xff")
            )


def test_settings(results):
    print("\n--- SETTINGS AND PRIVACY ---")

    settings = results.get("/settings")

    if settings:
        check(
            "Password hash excluded from profile response",
            "password_hash" not in settings["profile"]
        )

        check(
            "Database credentials excluded from settings",
            "db_password" not in settings
            and "database_password" not in settings
        )

        check(
            "PKR currency configured",
            settings["preferences"]["currency"] == "PKR"
        )


def test_logout():
    print("\n--- SESSION TERMINATION ---")

    status, _ = request(
        "/auth/logout",
        authenticated,
        {}
    )

    check("Logout successful", status == 200)

    status, _ = request("/farms", authenticated)

    check(
        "Access revoked after logout",
        status == 401
    )


def main():
    print("=" * 55)
    print("OPENWEED — SECURITY AND REGRESSION TESTS")
    print("=" * 55)

    test_security()

    if login():
        try:
            results = test_endpoints()

            test_financial_records(results)
            test_saved_images(results)
            test_settings(results)

        finally:
            test_logout()

    else:
        skip("Authenticated tests require successful login")

    print("\n" + "=" * 55)
    print(f"PASSED:  {passed}")
    print(f"FAILED:  {failed}")
    print(f"SKIPPED: {skipped}")
    print("=" * 55)

    if failed:
        print("RESULT: Issues require investigation.")
    elif skipped:
        print("RESULT: Executed tests passed; coverage incomplete.")
    else:
        print("RESULT: All smoke tests passed.")

    raise SystemExit(1 if failed else 0)


if __name__ == "__main__":
    main()
