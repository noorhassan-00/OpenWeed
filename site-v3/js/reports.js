
/* OpenWeed Reports and Data Export */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const $ = id => document.getElementById(id);
    const page = $("page-reports");

    if (!page) return;

    const state = {
        farms: [],
        plots: [],
        report: null,
        busy: false
    };

    const types = {
        financial: "Financial Performance",
        expenses: "Expense Report",
        inventory: "Current Inventory",
        sales: "Sales Report",
        ledger: "Outstanding Ledger",
        loans: "Loan Report",
        detections: "Detection History",
        treatments: "Weed Treatment Report",
        tasks: "Task Report"
    };

    page.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Reports</h1>
                    <p>Generate and export agricultural business reports.</p>
                </div>
            </div>

            <section class="ow-land-panel">
                <h2>Report Configuration</h2>

                <form id="ow-report-form" class="ow-land-form">
                    <div class="ow-land-field">
                        <label for="ow-report-type">Report Type</label>
                        <select id="ow-report-type">
                            <option value="financial">Financial Performance</option>
                            <option value="expenses">Expense Report</option>
                            <option value="inventory">Current Inventory</option>
                            <option value="sales">Sales Report</option>
                            <option value="ledger">Outstanding Ledger</option>
                            <option value="loans">Loan Report</option>
                            <option value="detections">Detection History</option>
                            <option value="treatments">Weed Treatment Report</option>
                            <option value="tasks">Task Report</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-report-farm">Farm</label>
                        <select id="ow-report-farm">
                            <option value="">All farms</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-report-start">From Date</label>
                        <input type="date" id="ow-report-start">
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-report-end">To Date</label>
                        <input type="date" id="ow-report-end">
                    </div>

                    <button class="ow-land-button" type="submit"
                        id="ow-report-generate">
                        Generate Report
                    </button>
                </form>
            </section>

            <div id="ow-report-message"
                class="ow-land-message" role="status">
                Select a report and generate it.
            </div>

            <div class="ow-land-actions">
                <button id="ow-report-csv"
                    type="button" class="ow-land-button secondary" disabled>
                    Export CSV
                </button>

                <button id="ow-report-print"
                    type="button" class="ow-land-button secondary" disabled>
                    Print / Save PDF
                </button>
            </div>

            <section id="ow-report-preview"
                class="ow-land-panel" hidden></section>
        </div>
    `;

    function el(tag, cls = "", text = "") {
        const node = document.createElement(tag);
        node.className = cls;
        node.textContent = String(text);
        return node;
    }

    function message(text, error = false) {
        const node = $("ow-report-message");
        node.textContent = text;
        node.className = "ow-land-message " +
            (error ? "error" : "success");
    }

    const raw = value => value === null || value === undefined
        ? "" : String(value);

    const columns = {
        expenses: [
            ["Expense ID", "expense_id"],
            ["Date", "expense_date"],
            ["Farm", "farm_name"],
            ["Plot", "plot_name"],
            ["Description", "description"],
            ["Category", "category_name"],
            ["Accounting Type", "accounting_type"],
            ["Contact", "contact_name"],
            ["Total (PKR)", "total_amount"],
            ["Paid (PKR)", "amount_paid"],
            ["Outstanding (PKR)", "outstanding_amount"]
        ],
        inventory: [
            ["Item", "item_name"],
            ["Farm", "farm_name"],
            ["Category", "category"],
            ["Current Stock", "stock_quantity"],
            ["Unit", "base_unit"],
            ["Minimum Stock", "minimum_stock"],
            ["Storage", "storage_location"]
        ],
        sales: [
            ["Invoice", "invoice_number"],
            ["Date", "sale_date"],
            ["Farm", "farm_name"],
            ["Buyer", "buyer_name"],
            ["Quantity (kg)", "total_quantity_kg"],
            ["Gross (PKR)", "gross_amount"],
            ["Deductions (PKR)", "total_deductions"],
            ["Net (PKR)", "net_amount"],
            ["Received (PKR)", "amount_received"],
            ["Outstanding (PKR)", "outstanding_amount"]
        ],
        ledger: [
            ["Source", "source_type"],
            ["Description", "description"],
            ["Farm", "farm_name"],
            ["Contact", "contact_name"],
            ["Transaction Date", "transaction_date"],
            ["Due Date", "due_date"],
            ["Balance Type", "balance_type"],
            ["Original (PKR)", "original_amount"],
            ["Settled (PKR)", "settled_amount"],
            ["Outstanding (PKR)", "outstanding_amount"],
            ["Status", "payment_status"]
        ],
        loans: [
            ["Loan ID", "loan_id"],
            ["Farm", "farm_name"],
            ["Contact", "contact_name"],
            ["Loan Type", "loan_type"],
            ["Date", "loan_date"],
            ["Due Date", "due_date"],
            ["Principal (PKR)", "principal_amount"],
            ["Repaid (PKR)", "repaid_amount"],
            ["Outstanding (PKR)", "outstanding_amount"]
        ],
        detections: [
            ["Scan ID", "scan_id"],
            ["Scan Date", "scanned_at"],
            ["Source", "source"],
            ["Mode", "detection_mode"],
            ["Plot", "plot_name"],
            ["Crop", "crop_name"],
            ["Detections", "total"],
            ["Weed Detections", "weeds"],
            ["Average Confidence (%)", "confidence"],
            ["Processing Time (ms)", "processing_ms"]
        ],
        treatments: [
            ["Treatment ID", "treatment_id"],
            ["Treatment Date", "treatment_date"],
            ["Plot", "plot_name"],
            ["Method", "treatment_method"],
            ["Status", "status"],
            ["Weed Detections", "weed_count"],
            ["Outcome", "outcomes"],
            ["Recorded Cost (PKR)", "total_cost"]
        ],
        tasks: [
            ["Task ID", "task_id"],
            ["Task", "title"],
            ["Farm", "farm_name"],
            ["Plot", "plot_name"],
            ["Type", "task_type"],
            ["Priority", "priority"],
            ["Due Date", "due_date"],
            ["Status", "deadline_status"]
        ]
    };

    function makeTable(doc, headers, records) {
        const wrapper = doc.createElement("div");

        wrapper.style.overflowX = "auto";

        const table = doc.createElement("table");

        table.style.cssText =
            "width:100%;border-collapse:collapse;font-size:13px";

        const head = doc.createElement("thead");
        const headRow = doc.createElement("tr");

        headers.forEach(header => {
            const cell = doc.createElement("th");
            cell.textContent = header;
            cell.style.cssText =
                "padding:10px;text-align:left;border:1px solid #aab6ad";

            headRow.appendChild(cell);
        });

        head.appendChild(headRow);

        const body = doc.createElement("tbody");

        records.forEach(record => {
            const row = doc.createElement("tr");

            record.forEach(value => {
                const cell = doc.createElement("td");
                cell.textContent = raw(value);

                cell.style.cssText =
                    "padding:9px;border:1px solid #aab6ad";

                row.appendChild(cell);
            });

            body.appendChild(row);
        });

        table.append(head, body);
        wrapper.appendChild(table);
        return wrapper;
    }

    async function loadOptions() {
        try {
            const data = await api.request("/financial-report");

            state.farms = data.options.farms;
            state.plots = data.options.plots;

            const select = $("ow-report-farm");
            const old = select.value;

            select.replaceChildren(new Option("All farms", ""));

            state.farms.forEach(farm => {
                select.appendChild(new Option(
                    farm.farm_name +
                        (farm.is_active ? "" : " (Archived)"),
                    farm.farm_id
                ));
            });

            if (Array.from(select.options).some(o => o.value === old))
                select.value = old;

        } catch (error) {
            message("Unable to load farm options.", true);
        }
    }

    function clearReport() {
        state.report = null;
        $("ow-report-csv").disabled = true;
        $("ow-report-print").disabled = true;
        $("ow-report-preview").hidden = true;
    }

    function updateDateFields() {
        const snapshot = ["inventory", "ledger"].includes(
            $("ow-report-type").value
        );

        for (const id of ["ow-report-start", "ow-report-end"]) {
            $(id).disabled = snapshot;

            if (snapshot) $(id).value = "";
        }
    }

    async function generate() {
        if (state.busy) return;

        const type = $("ow-report-type").value;
        const farm = $("ow-report-farm").value;
        const start = $("ow-report-start").value;
        const end = $("ow-report-end").value;

        if (start && end && start > end) {
            message("The start date cannot follow the end date.", true);
            return;
        }

        state.busy = true;

        clearReport();

        $("ow-report-generate").disabled = true;

        const formControls = Array.from(
            $("ow-report-form").querySelectorAll("input, select")
        );

        formControls.forEach(control => control.disabled = true);

        message("Generating report from saved records...");

        let headers = [];
        let records = [];
        let notes = [];

        const selectedFarm = state.farms.find(f =>
            String(f.farm_id) === farm
        );

        const plotIds = new Set(
            state.plots.filter(p => String(p.farm_id) === farm)
                .map(p => String(p.plot_id))
        );

        function matches(record, dateKey = null) {
            if (farm) {
                if (record.farm_id !== undefined) {
                    if (String(record.farm_id) !== farm) return false;
                } else {
                    if (!plotIds.has(String(record.plot_id))) return false;
                }
            }

            if (dateKey && (start || end)) {
                const date = raw(record[dateKey]).slice(0, 10);

                if (!date) return false;
                if (start && date < start) return false;
                if (end && date > end) return false;
            }

            return true;
        }

        try {
            let data = [];

            if (type === "financial") {
                const params = new URLSearchParams();

                if (farm) params.set("farm_id", farm);
                if (start) params.set("start_date", start);
                if (end) params.set("end_date", end);

                const financial = await api.request(
                    `/financial-report?${params}`
                );

                headers = [
                    "Section", "Metric / Period",
                    "Amount (PKR)", "Revenue (PKR)",
                    "Operating Costs (PKR)", "Recorded Profit (PKR)"
                ];

                Object.entries(financial.summary).forEach(([key, value]) => {
                    if (["profit_margin", "sold_kg"].includes(key)) {
                        notes.push(
                            key === "profit_margin"
                                ? `Profit margin: ${value ?? "N/A"}%`
                                : `Quantity sold: ${value} kg`
                        );

                        return;
                    }

                    records.push([
                        "Summary", key.replaceAll("_", " "),
                        value, "", "", ""
                    ]);
                });

                financial.monthly.forEach(month => {
                    records.push([
                        "Monthly Performance", month.month, "",
                        month.revenue, month.cost, month.profit
                    ]);
                });

                financial.cost_categories.forEach(category => {
                    records.push([
                        "Cost Breakdown", category.category,
                        category.amount, "", "", ""
                    ]);
                });

                if (financial.cash_flow) {
                    Object.entries(financial.cash_flow).forEach(([key, value]) => {
                        records.push([
                            "Cash Flow", key.replaceAll("_", " "),
                            value, "", "", ""
                        ]);
                    });
                }

                notes.push(
                    "Recorded operating profit is provisional.",
                    "Unallocated treatment and lease costs, depreciation and complete crop valuation are not included."
                );

            } else {
                if (["expenses", "inventory"].includes(type)) {
                    const operations = await api.request("/operations");

                    data = type === "expenses"
                        ? operations.expenses.filter(e =>
                            e.status === "active" &&
                            matches(e, "expense_date"))
                        : operations.inventory.filter(i => matches(i));

                } else if (["sales", "ledger", "loans"].includes(type)) {
                    const business = await api.request("/business");

                    if (type === "sales") {
                        data = business.sales.filter(s =>
                            s.status === "posted" &&
                            matches(s, "sale_date")
                        );

                    } else if (type === "ledger") {
                        data = business.ledger.filter(l =>
                            Number(l.outstanding_amount) > 0 &&
                            matches(l)
                        );

                    } else {
                        data = business.loans.filter(l =>
                            matches(l, "loan_date")
                        );
                    }

                } else if (type === "detections") {
                    // Export at most 1,000 saved scan snapshots.
                    let offset = 0;
                    let more = true;

                    while (more && offset < 1000) {
                        const params = new URLSearchParams({offset});

                        if (start) params.set("start_date", start);
                        if (end) params.set("end_date", end);

                        const result = await api.request(`/scans?${params}`);

                        data.push(...result.scans.filter(s => matches(s)));

                        more = result.has_more;
                        offset += 50;
                    }

                    if (more) notes.push(
                        "Export limited to the latest 1,000 matching-date scans before farm filtering."
                    );

                    notes.push(
                        "Detections are saved AI predictions, not unique plants."
                    );

                } else if (type === "treatments") {
                    const result = await api.request("/treatments");

                    data = result.treatments.filter(t =>
                        matches(t, "treatment_date")
                    );

                } else if (type === "tasks") {
                    const result = await api.request("/tasks");

                    data = result.tasks.filter(t =>
                        matches(t, "due_date")
                    );
                }

                headers = columns[type].map(column => column[0]);

                records = data.map(record =>
                    columns[type].map(column => raw(record[column[1]]))
                );

                if (type === "inventory" || type === "ledger")
                    notes.push("Current snapshot; historical dates do not apply.");

                if (type === "loans")
                    notes.push("Date filters refer to loan disbursement dates; outstanding balances are current.");

                if (["expenses", "sales"].includes(type))
                    notes.push("Payment balances are current, not historical as-of-date balances.");
            }

            const report = {
                title: types[type],
                farm: selectedFarm?.farm_name || "All farms",
                period: ["inventory", "ledger"].includes(type)
                    ? "Current snapshot"
                    : `${start || "Beginning"} to ${end || "Present"}`,
                generated: new Date().toLocaleString("en-PK", {
                    timeZone: "Asia/Karachi"
                }),
                headers,
                records,
                notes
            };

            state.report = report;

            const preview = $("ow-report-preview");

            preview.replaceChildren(
                el("h2", "", report.title),
                el("p", "", `Farm: ${report.farm}`),
                el("p", "", `Period: ${report.period}`),
                el("p", "", `Generated: ${report.generated}`),
                el("p", "", `Rows: ${records.length}`)
            );

            if (records.length)
                preview.appendChild(makeTable(
                    document, headers, records
                ));
            else
                preview.appendChild(
                    el("p", "ow-land-empty", "No matching records.")
                );

            notes.forEach(note => preview.appendChild(el("p", "", note)));

            preview.hidden = false;

            $("ow-report-csv").disabled = false;
            $("ow-report-print").disabled = false;

            message("Report generated successfully.");

        } catch (error) {
            message(
                typeof error.detail === "string"
                    ? error.detail : "Unable to generate report.",
                true
            );

        } finally {
            state.busy = false;

            $("ow-report-generate").disabled = false;

            formControls.forEach(control => control.disabled = false);

            updateDateFields();
        }
    }

    // Protect spreadsheet applications against CSV formula injection.
    function csvCell(value) {
        let text = raw(value);

        const numeric = /^-?\d+(\.\d+)?$/.test(text);

        if (!numeric && /^[\s]*[=+\-@]/.test(text))
            text = "'" + text;

        if (/^[\t\r\n]/.test(text))
            text = "'" + text;

        return '"' + text.replaceAll('"', '""') + '"';
    }

    function exportCSV() {
        const report = state.report;

        if (!report) return;

        const csv = [
            report.headers,
            ...report.records
        ].map(row => row.map(csvCell).join(",")).join("\r\n");

        const blob = new Blob(
            ["\uFEFF", csv],
            {type: "text/csv;charset=utf-8"}
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "OpenWeed-" + report.title.toLowerCase()
                .replaceAll(" ", "-") + ".csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function printReport() {
        const report = state.report;

        if (!report) return;

        const popup = window.open("", "_blank");

        if (!popup) {
            message("Allow pop-ups to print your report.", true);
            return;
        }

        popup.opener = null;

        const doc = popup.document;

        doc.title = `OpenWeed — ${report.title}`;

        doc.body.style.cssText =
            "font:14px/1.5 Arial,sans-serif;color:#163d2b;padding:24px";

        function text(tag, value) {
            const node = doc.createElement(tag);
            node.textContent = value;
            doc.body.appendChild(node);
        }

        const style = doc.createElement("style");

        style.textContent = `
            @page { size: A4 landscape; margin: 12mm; }
            @media print {
                thead { display: table-header-group; }
                tr { break-inside: avoid; }
                body { padding: 0 !important; }
            }
        `;

        doc.head.appendChild(style);

        text("h1", "OPENWEED");
        text("h2", report.title);
        text("p", `Farm: ${report.farm}`);
        text("p", `Period: ${report.period}`);
        text("p", `Generated: ${report.generated}`);

        doc.body.appendChild(makeTable(
            doc, report.headers, report.records
        ));

        report.notes.forEach(note => text("p", note));

        text("p", "Generated by OpenWeed Agricultural Management System.");

        popup.focus();
        popup.print();
    }

    $("ow-report-form").addEventListener("submit", event => {
        event.preventDefault();
        generate();
    });

    $("ow-report-type").addEventListener("change", () => {
        clearReport();
        updateDateFields();
    });

    for (const id of [
        "ow-report-farm", "ow-report-start", "ow-report-end"
    ]) {
        $(id).addEventListener("change", clearReport);
    }

    $("ow-report-csv").addEventListener("click", exportCSV);
    $("ow-report-print").addEventListener("click", printReport);

    let active = false;

    new MutationObserver(() => {
        const current = page.classList.contains("active");

        if (current && !active) loadOptions();

        active = current;

    }).observe(page, {
        attributes: true,
        attributeFilter: ["class"]
    });

    if (page.classList.contains("active")) loadOptions();

})();
