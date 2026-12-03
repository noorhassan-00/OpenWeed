
/* OpenWeed Financial Reports and Farm Dashboard */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const $ = id => document.getElementById(id);

    const dashboard = $("page-farm-dashboard");
    const profitPage = $("page-profit-loss");

    if (!dashboard || !profitPage) return;

    const charts = new Map();

    const state = {
        options: {
            farms: [],
            plots: [],
            seasons: []
        },
        dashboardBusy: false,
        reportBusy: false
    };

    const money = value =>
        value === null || value === undefined
            ? "—"
            : new Intl.NumberFormat("en-PK", {
                style: "currency",
                currency: "PKR",
                currencyDisplay: "code"
            }).format(Number(value));

    const number = value =>
        new Intl.NumberFormat("en-PK", {
            maximumFractionDigits: 3
        }).format(Number(value || 0));

    const acres = value => `${number(value)} acres`;

    const pretty = value =>
        String(value || "Not specified")
            .replaceAll("_", " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());

    function el(tag, cls = "", text = "") {
        const node = document.createElement(tag);

        node.className = cls;
        node.textContent = String(text);

        return node;
    }

    function message(id, text, error = false) {
        const node = $(id);

        node.textContent = text;

        node.className =
            "ow-land-message " + (error ? "error" : "success");
    }

    dashboard.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Farm Dashboard</h1>
                    <p>Overview of your agricultural and business activities.</p>
                </div>

                <button id="ow-dashboard-refresh"
                    class="ow-land-button secondary"
                    type="button">Refresh</button>
            </div>

            <div class="ow-land-message"
                id="ow-dashboard-message" role="status">
                Loading dashboard...
            </div>

            <section class="ow-land-panel">
                <h2>Financial Overview — All Time</h2>
                <div class="ow-land-stats"
                    id="ow-dashboard-finance"></div>
                <p>
                    Recorded operating profit is provisional.
                    Production cost allocation is incomplete.
                </p>
            </section>

            <section class="ow-land-panel">
                <h2>Land and Cultivation</h2>
                <div class="ow-land-stats"
                    id="ow-dashboard-land"></div>
                <div id="ow-dashboard-crops"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Revenue and Operating Costs</h2>
                <div id="ow-dashboard-revenue-chart"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Outstanding Financial Balances</h2>
                <div class="ow-land-stats"
                    id="ow-dashboard-balances"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Detection and Treatment</h2>
                <div class="ow-land-stats"
                    id="ow-dashboard-detection"></div>

                <p>
                    Detection counts represent saved predictions,
                    not unique plants.
                </p>

                <div id="ow-dashboard-detection-chart"></div>
                <div id="ow-dashboard-treatment-chart"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Inventory and Low Stock</h2>
                <div class="ow-land-stats"
                    id="ow-dashboard-inventory"></div>
                <div id="ow-dashboard-low-stock"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Upcoming Tasks</h2>
                <div id="ow-dashboard-tasks"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Recent Transactions</h2>
                <div id="ow-dashboard-transactions"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Weather and Field Conditions</h2>
                <p>Weather integration is scheduled for the next batch.</p>
            </section>
        </div>
    `;

    profitPage.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Profit &amp; Loss</h1>
                    <p>Review recorded revenue, operating costs and cash flow.</p>
                </div>

                <button id="ow-profit-refresh"
                    class="ow-land-button secondary"
                    type="button">Refresh</button>
            </div>

            <div class="ow-land-message"
                id="ow-profit-message" role="status">
                Loading financial report...
            </div>

            <section class="ow-land-panel">
                <h2>Report Filters</h2>

                <form id="ow-profit-filter"
                    class="ow-land-form">

                    <div class="ow-land-field">
                        <label for="ow-profit-farm">Farm</label>
                        <select id="ow-profit-farm" name="farm_id">
                            <option value="">All farms</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-profit-plot">Plot</label>
                        <select id="ow-profit-plot" name="plot_id">
                            <option value="">All plots</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-profit-season">Crop Season</label>
                        <select id="ow-profit-season" name="season_id">
                            <option value="">All seasons</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-profit-start">From Date</label>
                        <input id="ow-profit-start"
                            name="start_date" type="date">
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-profit-end">To Date</label>
                        <input id="ow-profit-end"
                            name="end_date" type="date">
                    </div>

                    <div class="ow-land-actions">
                        <button class="ow-land-button"
                            type="submit">Apply Filters</button>

                        <button class="ow-land-button secondary"
                            id="ow-profit-reset"
                            type="button">Reset</button>
                    </div>
                </form>

                <div class="ow-land-actions"
                    id="ow-profit-periods"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Financial Performance</h2>
                <div class="ow-land-stats"
                    id="ow-profit-summary"></div>

                <div class="ow-land-message">
                    Recorded operating profit equals net sales minus
                    recorded direct expenses and supply consumption
                    or wastage. It is not audited accounting profit.
                </div>
            </section>

            <section class="ow-land-panel">
                <h2>Cash Flow</h2>
                <div class="ow-land-stats"
                    id="ow-profit-cash"></div>
                <p>
                    Loan principal is included in cash flow,
                    but excluded from operating profit.
                    Cash flow is not the bank or cash balance.
                </p>
            </section>

            <section class="ow-land-panel">
                <h2>Monthly Financial Performance</h2>
                <div id="ow-profit-monthly-chart"></div>
                <div id="ow-profit-monthly-table"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Operating Cost Breakdown</h2>
                <div id="ow-profit-cost-chart"></div>
                <div id="ow-profit-cost-table"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Farm, Plot and Crop Season Performance</h2>
                <p>
                    Unallocated costs remain separate.
                    Per-acre and per-kg figures reflect the selected
                    reporting period rather than full lifecycle costs.
                </p>
                <div id="ow-profit-breakdown"></div>
            </section>
        </div>
    `;

    function stats(id, entries) {
        const target = $(id);

        target.replaceChildren();

        entries.forEach(([label, value]) => {
            const card = el("div", "ow-land-stat");

            const result = el("strong", "", value);

            result.style.overflowWrap = "anywhere";

            card.append(
                el("span", "", label),
                result
            );

            target.appendChild(card);
        });
    }

    function table(id, headers, data) {
        const target = $(id);

        target.replaceChildren();

        if (!data.length) {
            target.appendChild(
                el("div", "ow-land-empty", "No records available.")
            );

            return;
        }

        const wrapper = el("div");

        wrapper.style.overflowX = "auto";
        wrapper.style.marginTop = "16px";

        const grid = el("table");

        grid.style.width = "100%";
        grid.style.borderCollapse = "collapse";

        const head = el("thead");
        const headRow = el("tr");

        headers.forEach(label => {
            const cell = el("th", "", label);

            cell.style.cssText =
                "padding:12px;text-align:left;border-bottom:1px solid var(--border)";

            headRow.appendChild(cell);
        });

        head.appendChild(headRow);

        const body = el("tbody");

        data.forEach(record => {
            const row = el("tr");

            record.forEach(value => {
                const cell = el("td", "", value ?? "—");

                cell.style.cssText =
                    "padding:12px;border-bottom:1px solid var(--border)";

                row.appendChild(cell);
            });

            body.appendChild(row);
        });

        grid.append(head, body);

        wrapper.appendChild(grid);
        target.appendChild(wrapper);
    }

    function chart(id, type, labels, datasets) {
        const target = $(id);

        if (charts.has(id)) {
            charts.get(id).destroy();
            charts.delete(id);
        }

        target.replaceChildren();

        if (!labels.length) {
            target.appendChild(
                el("div", "ow-land-empty", "No chart data available.")
            );

            return;
        }

        if (!window.Chart) {
            target.appendChild(
                el("p", "", "Chart library unavailable. See the numeric records.")
            );

            return;
        }

        const wrapper = el("div");

        wrapper.style.height =
            type === "doughnut" ? "300px" : "280px";

        wrapper.style.position = "relative";
        wrapper.style.margin = "16px 0";

        const canvas = el("canvas");

        wrapper.appendChild(canvas);
        target.appendChild(wrapper);

        const textColor = getComputedStyle(target).color;

        const instance = new window.Chart(canvas, {
            type,
            data: {labels, datasets},

            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,

                plugins: {
                    legend: {
                        labels: {
                            color: textColor
                        }
                    }
                },

                ...(type !== "doughnut" ? {
                    scales: {
                        x: {
                            ticks: {color: textColor}
                        },
                        y: {
                            ticks: {color: textColor},
                            beginAtZero: true
                        }
                    }
                } : {})
            }
        });

        charts.set(id, instance);
    }

    function monthlyChart(id, records) {
        chart(
            id,
            "bar",
            records.map(r => r.month),
            [
                {
                    label: "Net Revenue (PKR)",
                    data: records.map(r => Number(r.revenue)),
                    backgroundColor: "#79b84a"
                },
                {
                    label: "Operating Costs (PKR)",
                    data: records.map(r => Number(r.cost)),
                    backgroundColor: "#d69b4c"
                }
            ]
        );
    }

    function setOptions(select, records, key, label, placeholder) {
        const previous = select.value;

        select.replaceChildren(
            new Option(placeholder, "")
        );

        records.forEach(record => {
            select.appendChild(
                new Option(label(record), String(record[key]))
            );
        });

        if (Array.from(select.options).some(
            option => option.value === previous
        )) {
            select.value = previous;
        }
    }

    function updateFilters() {
        const options = state.options;

        const farmSelect = $("ow-profit-farm");
        const plotSelect = $("ow-profit-plot");
        const seasonSelect = $("ow-profit-season");

        setOptions(
            farmSelect, options.farms, "farm_id",
            f => f.farm_name + (f.is_active ? "" : " (Archived)"),
            "All farms"
        );

        const plots = options.plots.filter(p =>
            !farmSelect.value ||
            String(p.farm_id) === farmSelect.value
        );

        setOptions(
            plotSelect, plots, "plot_id",
            p => `${p.farm_name} — ${p.plot_name}`,
            "All plots"
        );

        const seasons = options.seasons.filter(s =>
            (!farmSelect.value ||
                String(s.farm_id) === farmSelect.value) &&
            (!plotSelect.value ||
                String(s.plot_id) === plotSelect.value)
        );

        setOptions(
            seasonSelect, seasons, "season_id",
            s => `${s.plot_name} — ${s.crop_name} — ${s.season_name}`,
            "All seasons"
        );
    }

    function renderReport(data) {
        const summary = data.summary;

        stats("ow-profit-summary", [
            ["Gross Revenue", money(summary.gross_revenue)],
            ["Sales Deductions", money(summary.deductions)],
            ["Net Revenue", money(summary.net_revenue)],
            ["Operating Costs", money(summary.operating_cost)],
            ["Recorded Operating Profit", money(summary.recorded_profit)],
            ["Profit Margin", summary.profit_margin === null
                ? "—" : `${number(summary.profit_margin)}%`],
            ["Inventory Purchases", money(summary.inventory_purchases)],
            ["Capital Asset Purchases", money(summary.capital_asset_purchases)],
            ["Crop Quantity Sold", `${number(summary.sold_kg)} kg`]
        ]);

        if (data.cash_flow) {
            const cash = data.cash_flow;

            stats("ow-profit-cash", [
                ["Payments Received", money(cash.payments_received)],
                ["Payments Made", money(cash.payments_made)],
                ["Loan Principal Received", money(cash.loan_principal_received)],
                ["Loan Principal Lent", money(cash.loan_principal_lent)],
                ["Total Cash In", money(cash.cash_in)],
                ["Total Cash Out", money(cash.cash_out)],
                ["Net Cash Flow", money(cash.net_cash_flow)]
            ]);

        } else {
            $("ow-profit-cash").replaceChildren(
                el(
                    "div",
                    "ow-land-empty",
                    "Select a farm or all farms to view cash flow."
                )
            );
        }

        monthlyChart(
            "ow-profit-monthly-chart",
            data.monthly
        );

        table(
            "ow-profit-monthly-table",
            ["Month", "Revenue", "Operating Cost", "Recorded Profit"],
            data.monthly.map(r => [
                r.month,
                money(r.revenue),
                money(r.cost),
                money(r.profit)
            ])
        );

        chart(
            "ow-profit-cost-chart",
            "doughnut",
            data.cost_categories.map(r => r.category),
            [{
                data: data.cost_categories.map(r => Number(r.amount)),
                backgroundColor: [
                    "#79b84a", "#315b45", "#d69b4c",
                    "#659cb5", "#9a83b6", "#d27a72",
                    "#7d9f94", "#b8aa68"
                ]
            }]
        );

        table(
            "ow-profit-cost-table",
            ["Cost Category", "Amount"],
            data.cost_categories.map(r => [
                pretty(r.category),
                money(r.amount)
            ])
        );

        table(
            "ow-profit-breakdown",
            [
                "Farm", "Plot", "Season", "Crop",
                "Revenue", "Cost", "Recorded Profit",
                "Sold (kg)", "Harvested (kg)",
                "Profit / Acre", "Period Cost / Harvested kg"
            ],
            data.breakdown.map(r => [
                r.farm_name,
                r.plot_name,
                r.season_name,
                r.crop_name,
                money(r.revenue),
                money(r.cost),
                money(r.profit),
                number(r.sold_kg),
                number(r.harvested_kg),
                money(r.profit_per_acre),
                money(r.period_cost_per_harvested_kg)
            ])
        );
    }

    async function loadReport() {
        if (state.reportBusy) return;

        state.reportBusy = true;

        const refresh = $("ow-profit-refresh");
        const form = $("ow-profit-filter");

        const params = new URLSearchParams();

        for (const [key, value] of new FormData(form)) {
            if (value) params.set(key, value);
        }

        const controls = [
            ...form.querySelectorAll("input, select, button"),
            refresh,
            ...$("ow-profit-periods").querySelectorAll("button")
        ];

        controls.forEach(control => {
            control.disabled = true;
        });

        message("ow-profit-message", "Calculating financial report...");

        try {
            const data = await api.request(
                `/financial-report?${params}`
            );

            state.options = data.options;

            updateFilters();
            renderReport(data);

            message(
                "ow-profit-message",
                "Financial report updated from database records."
            );

        } catch (error) {
            [
                "ow-profit-summary",
                "ow-profit-cash",
                "ow-profit-monthly-table",
                "ow-profit-cost-table",
                "ow-profit-breakdown"
            ].forEach(id => $(id).replaceChildren());

            chart("ow-profit-monthly-chart", "bar", [], []);
            chart("ow-profit-cost-chart", "doughnut", [], []);

            message(
                "ow-profit-message",
                typeof error.detail === "string"
                    ? error.detail
                    : "Unable to load the financial report.",
                true
            );

        } finally {
            state.reportBusy = false;

            controls.forEach(control => {
                control.disabled = false;
            });
        }
    }

    function renderDashboard(data, financial) {
        const summary = financial.summary;
        const cash = financial.cash_flow;

        stats("ow-dashboard-finance", [
            ["Net Sales Revenue", money(summary.net_revenue)],
            ["Operating Costs", money(summary.operating_cost)],
            ["Recorded Operating Profit", money(summary.recorded_profit)],
            ["Net Cash Flow", money(cash?.net_cash_flow)],
            ["Cash Received", money(cash?.cash_in)],
            ["Cash Paid", money(cash?.cash_out)]
        ]);

        const land = data.land;

        stats("ow-dashboard-land", [
            ["Registered Farms", number(land.farm_count)],
            ["Agricultural Plots", number(land.plot_count)],
            ["Total Land", acres(land.total_area)],
            ["Owned Land", acres(land.owned_area)],
            ["Leased Land", acres(land.leased_area)],
            ["Cultivated Land", acres(land.cultivated_area)],
            ["Uncultivated Land", acres(land.uncultivated_area)],
            ["Growing Seasons", number(land.growing_seasons)]
        ]);

        table(
            "ow-dashboard-crops",
            ["Active Crop", "Growing Seasons", "Cultivated Area"],
            data.crops.map(c => [
                c.crop_name,
                number(c.seasons),
                acres(c.acres)
            ])
        );

        monthlyChart(
            "ow-dashboard-revenue-chart",
            financial.monthly
        );

        const balances = data.balances;

        stats("ow-dashboard-balances", [
            ["Receivables", money(balances.receivables)],
            ["Payables", money(balances.payables)],
            ["Outstanding Borrowed Loans", money(balances.borrowed_loans)],
            ["Outstanding Lent Loans", money(balances.lent_loans)],
            ["Overdue Financial Records", number(balances.overdue_records)]
        ]);

        const treatmentCount = status =>
            data.treatments
                .filter(t => t.status === status)
                .reduce((sum, t) => sum + Number(t.total), 0);

        stats("ow-dashboard-detection", [
            ["Saved Scans", number(data.scans.scans)],
            ["Recorded Detections", number(data.scans.detections)],
            ["Weed Detections", number(data.scans.weed_detections)],
            ["Pending Treatments", treatmentCount("pending")],
            ["Treatments in Progress", treatmentCount("in_progress")],
            ["Completed Treatments", treatmentCount("completed")]
        ]);

        chart(
            "ow-dashboard-detection-chart",
            "line",
            data.detection_months.map(r => r.month),
            [{
                label: "Saved Weed Detections",
                data: data.detection_months.map(r => Number(r.weeds)),
                borderColor: "#79b84a",
                backgroundColor: "#79b84a",
                tension: 0.2
            }]
        );

        chart(
            "ow-dashboard-treatment-chart",
            "doughnut",
            data.treatments.map(t => pretty(t.status)),
            [{
                data: data.treatments.map(t => Number(t.total)),
                backgroundColor: [
                    "#79b84a", "#d69b4c", "#659cb5", "#969696"
                ]
            }]
        );

        stats("ow-dashboard-inventory", [
            ["Inventory Items", number(data.inventory_count)],
            ["Harvested Stock", `${number(data.harvested_kg)} kg`],
            ["Low Stock Alerts", number(data.low_stock.length)]
        ]);

        table(
            "ow-dashboard-low-stock",
            ["Item", "Farm", "Remaining", "Minimum"],
            data.low_stock.map(i => [
                i.item_name,
                i.farm_name,
                `${number(i.current_stock)} ${i.base_unit}`,
                `${number(i.minimum_stock)} ${i.base_unit}`
            ])
        );

        table(
            "ow-dashboard-tasks",
            ["Task", "Due Date", "Priority", "Deadline Status"],
            data.tasks.map(t => [
                t.title,
                t.due_date || "—",
                pretty(t.priority),
                pretty(t.deadline_status)
            ])
        );

        table(
            "ow-dashboard-transactions",
            ["Type", "Date", "Description", "Amount"],
            data.recent_transactions.map(t => [
                t.record_type,
                t.record_date,
                t.description,
                money(t.amount)
            ])
        );
    }

    async function loadDashboard() {
        if (state.dashboardBusy) return;

        state.dashboardBusy = true;

        const refresh = $("ow-dashboard-refresh");

        refresh.disabled = true;

        message("ow-dashboard-message", "Loading farm dashboard...");

        try {
            const [data, financial] = await Promise.all([
                api.request("/farm-dashboard"),
                api.request("/financial-report")
            ]);

            renderDashboard(data, financial);

            message(
                "ow-dashboard-message",
                "Dashboard updated from database records."
            );

        } catch (error) {
            dashboard.querySelectorAll(
                ".ow-land-stats"
            ).forEach(node => node.replaceChildren());

            [
                "ow-dashboard-crops",
                "ow-dashboard-low-stock",
                "ow-dashboard-tasks",
                "ow-dashboard-transactions"
            ].forEach(id => $(id).replaceChildren());

            chart("ow-dashboard-revenue-chart", "bar", [], []);
            chart("ow-dashboard-detection-chart", "line", [], []);
            chart("ow-dashboard-treatment-chart", "doughnut", [], []);

            message(
                "ow-dashboard-message",
                "Unable to load dashboard. Check the backend.",
                true
            );

        } finally {
            state.dashboardBusy = false;
            refresh.disabled = false;
        }
    }

    function currentDate() {
        return new Intl.DateTimeFormat("sv-SE", {
            timeZone: "Asia/Karachi",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(new Date());
    }

    function periodButton(label, handler) {
        const button = el(
            "button", "ow-land-button secondary", label
        );

        button.type = "button";

        button.addEventListener("click", handler);

        return button;
    }

    $("ow-profit-periods").append(
        periodButton("This Month", () => {
            const today = currentDate();

            $("ow-profit-start").value = today.slice(0, 7) + "-01";
            $("ow-profit-end").value = today;

            loadReport();
        }),

        periodButton("This Year", () => {
            const today = currentDate();

            $("ow-profit-start").value = today.slice(0, 4) + "-01-01";
            $("ow-profit-end").value = today;

            loadReport();
        }),

        periodButton("All Time", () => {
            $("ow-profit-start").value = "";
            $("ow-profit-end").value = "";

            loadReport();
        })
    );

    $("ow-profit-farm").addEventListener("change", () => {
        $("ow-profit-plot").value = "";
        $("ow-profit-season").value = "";

        updateFilters();
    });

    $("ow-profit-plot").addEventListener("change", () => {
        $("ow-profit-season").value = "";

        updateFilters();
    });

    $("ow-profit-filter").addEventListener("submit", event => {
        event.preventDefault();
        loadReport();
    });

    $("ow-profit-reset").addEventListener("click", () => {
        $("ow-profit-filter").reset();

        updateFilters();
        loadReport();
    });

    $("ow-profit-refresh").addEventListener(
        "click", loadReport
    );

    $("ow-dashboard-refresh").addEventListener(
        "click", loadDashboard
    );

    function observePage(page, callback) {
        let previous = false;

        const observer = new MutationObserver(() => {
            const active = page.classList.contains("active");

            if (active && !previous) callback();

            previous = active;
        });

        observer.observe(page, {
            attributes: true,
            attributeFilter: ["class"]
        });

        if (page.classList.contains("active")) {
            previous = true;
            callback();
        }
    }

    observePage(dashboard, loadDashboard);
    observePage(profitPage, loadReport);

})();
