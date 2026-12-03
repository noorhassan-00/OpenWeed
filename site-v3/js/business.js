
/* OpenWeed Trading, Sales, Ledger and Loans */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const $ = id => document.getElementById(id);

    const pages = {
        trading: $("page-trading-sales"),
        ledger: $("page-ledger-loans")
    };

    if (!pages.trading || !pages.ledger) return;

    const state = {
        farms: [],
        plots: [],
        seasons: [],
        contacts: [],
        inventory: [],
        sales: [],
        sale_items: [],
        loans: [],
        ledger: [],
        payments: [],
        busy: false,
        ready: false
    };

    const money = value => new Intl.NumberFormat("en-PK", {
        style: "currency",
        currency: "PKR",
        currencyDisplay: "code"
    }).format(Number(value || 0));

    const pretty = value =>
        String(value || "Not specified")
            .replaceAll("_", " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());

    const today = () => new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Karachi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());

    function el(tag, cls = "", text = "") {
        const node = document.createElement(tag);
        node.className = cls;
        node.textContent = String(text);
        return node;
    }

    function button(label, handler, primary = false) {
        const node = el(
            "button",
            "ow-land-button" + (primary ? "" : " secondary"),
            label
        );

        node.type = "button";

        node.addEventListener("click", () => {
            if (!state.busy) handler();
        });

        return node;
    }

    function message(page, text, error = false) {
        const node = $(`ow-biz-${page}-message`);

        node.textContent = text;
        node.className =
            "ow-land-message " + (error ? "error" : "success");
    }

    function post(endpoint, payload) {
        return api.request(endpoint, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload)
        });
    }

    function errorText(error) {
        if (typeof error.detail === "string")
            return error.detail;

        if (error.status === 422)
            return "Check all entered values and selections.";

        if (error.status === 409)
            return "Record conflicts with existing transactions.";

        return "Operation could not be confirmed. Refresh before retrying.";
    }

    for (const [key, page] of Object.entries(pages)) {
        const trading = key === "trading";

        page.innerHTML = `
            <div class="ow-land">
                <div class="ow-land-heading">
                    <div>
                        <h1>${trading ? "Trading & Sales" : "Ledger & Loans"}</h1>
                        <p>${trading
                            ? "Manage agricultural sales and buyer payments."
                            : "Manage receivables, payables and outstanding loans."}</p>
                    </div>
                </div>

                <div class="ow-land-actions"
                    id="ow-biz-${key}-tools"></div>

                <div class="ow-land-stats"
                    id="ow-biz-${key}-stats"></div>

                <div class="ow-land-message"
                    id="ow-biz-${key}-message" role="status">
                    Loading records...
                </div>

                <section class="ow-land-panel"
                    id="ow-biz-${key}-form" hidden></section>

                <section class="ow-land-panel">
                    <div class="ow-land-section-heading">
                        <h2>${trading ? "Sales Records" : "Financial Ledger"}</h2>
                        <div class="ow-land-field">
                            <input id="ow-biz-${key}-search"
                                placeholder="Search records"
                                aria-label="Search records">
                        </div>
                    </div>

                    ${trading ? "" : `
                        <div class="ow-land-field">
                            <label for="ow-ledger-filter">Balance Type</label>
                            <select id="ow-ledger-filter">
                                <option value="">All records</option>
                                <option value="receivable">Receivables</option>
                                <option value="payable">Payables</option>
                                <option value="overdue">Overdue</option>
                                <option value="settled">Settled</option>
                            </select>
                        </div>
                    `}

                    <div class="ow-land-grid"
                        id="ow-biz-${key}-list"></div>
                </section>

                <section class="ow-land-panel">
                    <h2>${trading ? "Business Contacts" : "Loan Records"}</h2>
                    <div class="ow-land-grid"
                        id="ow-biz-${key}-secondary"></div>
                </section>

                <section class="ow-land-panel">
                    <h2>Payment History</h2>
                    <div class="ow-land-grid"
                        id="ow-biz-${key}-payments"></div>
                </section>
            </div>
        `;
    }

    const field = (name, label, type = "text", extra = {}) =>
        ({name, label, type, ...extra});

    const choose = (records, key, label) =>
        records.map(record => [
            String(record[key]),
            label(record)
        ]);

    const methods = [
        ["cash", "Cash"],
        ["bank_transfer", "Bank Transfer"],
        ["mobile_wallet", "Mobile Wallet"],
        ["cheque", "Cheque"],
        ["other", "Other"]
    ];

    const farmField = () => field(
        "farm_id", "Farm", "select", {
            required: true,
            choices: () => choose(
                state.farms, "farm_id", f => f.farm_name
            ),
            value: state.farms.length === 1
                ? state.farms[0].farm_id : ""
        }
    );

    const notesField = () => field(
        "notes", "Notes", "textarea", {maxLength: 5000}
    );

    function moneyField(name, label, value = "0") {
        return field(name, label, "number", {
            min: 0,
            step: "0.01",
            required: true,
            value
        });
    }

    function closeForm(page) {
        const panel = $(`ow-biz-${page}-form`);
        panel.hidden = true;
        panel.replaceChildren();
    }

    function openForm(
        page, heading, fields,
        endpoint, transform = data => data,
        tokenRequired = true
    ) {
        if (state.busy || !state.ready) return;

        const panel = $(`ow-biz-${page}-form`);

        panel.replaceChildren();

        const header = el("div", "ow-land-section-heading");

        header.append(
            el("h2", "", heading),
            button("Cancel", () => closeForm(page))
        );

        panel.appendChild(header);

        const form = el("form", "ow-land-form");

        const controls = new Map();

        const token = tokenRequired ? crypto.randomUUID() : null;

        const values = () =>
            Object.fromEntries(new FormData(form));

        fields.forEach(spec => {
            const wrapper = el(
                "div",
                "ow-land-field" +
                (spec.type === "textarea" ? " ow-land-full" : "")
            );

            const input = document.createElement(
                ["select", "textarea"].includes(spec.type)
                    ? spec.type : "input"
            );

            input.name = spec.name;
            input.id = `ow-biz-${page}-${spec.name}`;

            if (input.tagName === "INPUT")
                input.type = spec.type;

            input.required = Boolean(spec.required);

            for (const property of [
                "min", "max", "step", "maxLength"
            ]) {
                if (spec[property] !== undefined)
                    input[property] = spec[property];
            }

            if (spec.type !== "select")
                input.value = spec.value ?? "";

            const label = el("label", "", spec.label);

            label.htmlFor = input.id;

            wrapper.append(label, input);

            form.appendChild(wrapper);

            controls.set(spec.name, input);
        });

        function refreshSelects(initial = false) {
            fields.filter(spec =>
                spec.type === "select"
            ).forEach(spec => {
                const input = controls.get(spec.name);

                const previous = initial
                    ? String(spec.value ?? "")
                    : input.value;

                const choices = typeof spec.choices === "function"
                    ? spec.choices(values())
                    : spec.choices;

                input.replaceChildren(
                    new Option("Select an option", "")
                );

                choices.forEach(([value, label]) => {
                    input.appendChild(new Option(label, value));
                });

                if (Array.from(input.options).some(
                    option => option.value === previous
                )) {
                    input.value = previous;
                }
            });
        }

        refreshSelects(true);

        form.addEventListener("change", () => refreshSelects());

        if (
            controls.has("quantity") &&
            controls.has("unit_price")
        ) {
            const summary = el(
                "div", "ow-land-message ow-land-full"
            );

            function calculate() {
                const data = values();

                const gross =
                    Number(data.quantity || 0) *
                    Number(data.unit_price || 0);

                const deductions =
                    Number(data.commission || 0) +
                    Number(data.transport_deduction || 0) +
                    Number(data.other_deductions || 0);

                const net = gross - deductions;

                const received =
                    Number(data.received_amount || 0);

                summary.textContent =
                    `Gross: ${money(gross)} | ` +
                    `Net: ${money(net)} | ` +
                    `Outstanding: ${money(net - received)}`;
            }

            form.addEventListener("input", calculate);

            calculate();

            form.appendChild(summary);
        }

        const submit = el(
            "button", "ow-land-button", "Save Record"
        );

        submit.type = "submit";

        form.appendChild(submit);

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (state.busy || !state.ready) return;

            const data = {};

            for (const [key, value] of new FormData(form)) {
                data[key] = String(value).trim() || null;

                if (key.endsWith("_id") && data[key] !== null)
                    data[key] = Number(data[key]);
            }

            if (token) data.token = token;

            let body;

            try {
                body = transform(data);
            } catch (error) {
                message(page, error.message, true);
                return;
            }

            state.busy = true;
            submit.disabled = true;

            let committed = false;

            try {
                await post(endpoint, body);

                committed = true;

                closeForm(page);

                await load();

                message(page, `${heading}: saved successfully.`);

            } catch (error) {
                if (committed) {
                    state.ready = false;

                    message(
                        page,
                        "Record saved. Refresh to retrieve updated information.",
                        true
                    );
                } else {
                    if (!error.status || error.status >= 500)
                        state.ready = false;

                    message(page, errorText(error), true);
                }

            } finally {
                state.busy = false;
                submit.disabled = false;
            }
        });

        panel.appendChild(form);
        panel.hidden = false;
        panel.scrollIntoView({block: "nearest"});
    }

    function contactForm(page = "trading") {
        openForm(
            page,
            "Register Contact",
            [
                field("contact_name", "Contact Name", "text", {
                    required: true, maxLength: 150
                }),

                field("contact_type", "Contact Type", "select", {
                    required: true,
                    value: "buyer",
                    choices: [
                        ["buyer", "Buyer"],
                        ["supplier", "Supplier"],
                        ["commission_agent", "Commission Agent"],
                        ["market", "Market"],
                        ["ginning_factory", "Ginning Factory"],
                        ["sugar_mill", "Sugar Mill"],
                        ["landlord", "Landlord"],
                        ["other", "Other"]
                    ]
                }),

                field("business_name", "Business Name", "text", {
                    maxLength: 150
                }),

                field("phone", "Phone", "tel", {maxLength: 30}),

                field("address", "Address", "textarea", {
                    maxLength: 5000
                }),

                notesField()
            ],
            "/contacts",
            data => data,
            false
        );
    }

    function saleForm() {
        openForm(
            "trading",
            "Register Crop Sale",
            [
                farmField(),

                field("buyer_id", "Buyer", "select", {
                    required: true,
                    choices: () => choose(
                        state.contacts.filter(c => [
                            "buyer", "commission_agent",
                            "market", "ginning_factory",
                            "sugar_mill", "other"
                        ].includes(c.contact_type)),
                        "contact_id",
                        c => c.contact_name
                    )
                }),

                field("inventory_id", "Harvested Stock", "select", {
                    required: true,
                    choices: data => choose(
                        state.inventory.filter(i =>
                            String(i.farm_id) === data.farm_id &&
                            i.inventory_type === "harvested_crop" &&
                            Number(i.stock_quantity) > 0
                        ),
                        "inventory_id",
                        i => `${i.item_name} — ${i.stock_quantity} kg total`
                    )
                }),

                field("plot_id", "Agricultural Plot", "select", {
                    required: true,
                    choices: data => choose(
                        state.plots.filter(p =>
                            String(p.farm_id) === data.farm_id
                        ),
                        "plot_id",
                        p => p.plot_name
                    )
                }),

                field("season_id", "Crop Season", "select", {
                    required: true,
                    choices: data => {
                        const item = state.inventory.find(i =>
                            String(i.inventory_id) === data.inventory_id
                        );

                        return choose(
                            state.seasons.filter(s =>
                                item &&
                                String(s.plot_id) === data.plot_id &&
                                String(s.crop_id) === String(item.crop_id) &&
                                s.status !== "cancelled"
                            ),
                            "season_id",
                            s => `${s.crop_name} — ${s.season_name}`
                        );
                    }
                }),

                field("invoice_number", "Invoice Number", "text", {
                    required: true,
                    maxLength: 100,
                    value: "OW-" + crypto.randomUUID().slice(0, 8).toUpperCase()
                }),

                field("sale_date", "Sale Date", "date", {
                    required: true, max: today(), value: today()
                }),

                field("payment_due_date", "Payment Due Date", "date"),

                field("quantity", "Sale Quantity", "number", {
                    required: true, min: "0.001", step: "0.001"
                }),

                field("unit", "Weight Unit", "select", {
                    required: true,
                    value: "kg",
                    choices: [
                        ["kg", "Kilogram"],
                        ["tonne", "Tonne"]
                    ]
                }),

                field("unit_price", "Price per Selected Unit (PKR)", "number", {
                    required: true, min: 0, step: "0.0001"
                }),

                moneyField("commission", "Commission (PKR)"),
                moneyField("transport_deduction", "Transport Deduction (PKR)"),
                moneyField("other_deductions", "Other Deductions (PKR)"),
                moneyField("received_amount", "Amount Received (PKR)"),

                field("payment_method", "Payment Method", "select", {
                    required: true, value: "cash", choices: methods
                }),

                field("deduction_notes", "Deduction Details", "textarea", {
                    maxLength: 5000
                }),

                notesField()
            ],
            "/sales"
        );
    }

    function loanForm() {
        openForm(
            "ledger",
            "Register Loan",
            [
                farmField(),

                field("contact_id", "Lender / Borrower", "select", {
                    required: true,
                    choices: () => choose(
                        state.contacts, "contact_id", c => c.contact_name
                    )
                }),

                field("loan_type", "Loan Type", "select", {
                    required: true,
                    choices: [
                        ["borrowed", "Money Borrowed"],
                        ["lent", "Money Lent"]
                    ]
                }),

                field("principal_amount", "Principal Amount (PKR)", "number", {
                    required: true, min: "0.01", step: "0.01"
                }),

                field("loan_date", "Loan Disbursement Date", "date", {
                    required: true, value: today(), max: today()
                }),

                field("due_date", "Repayment Due Date", "date"),

                field("purpose", "Loan Purpose", "text", {maxLength: 255}),

                notesField()
            ],
            "/loans"
        );
    }

    function paymentForm(page, record) {
        const endpoint = record.source_type === "expense"
            ? `/expenses/${record.source_id}/payment`
            : `/business/${record.source_type}/${record.source_id}/payment`;

        openForm(
            page,
            record.balance_type === "payable"
                ? "Record Outgoing Payment"
                : "Record Incoming Payment",
            [
                field("amount", "Payment Amount (PKR)", "number", {
                    required: true,
                    min: "0.01",
                    max: record.outstanding_amount,
                    step: "0.01",
                    value: record.outstanding_amount
                }),

                field("payment_method", "Payment Method", "select", {
                    required: true, value: "cash", choices: methods
                }),

                field("reference_number", "Reference Number", "text", {
                    maxLength: 150
                }),

                notesField()
            ],
            endpoint
        );
    }

    function card(name, lines, amount = null) {
        const node = el("article", "ow-land-card");

        node.appendChild(el("h3", "", name));

        if (amount !== null)
            node.appendChild(el("strong", "ow-land-area", amount));

        lines.filter(Boolean).forEach(line => {
            node.appendChild(el("p", "", line));
        });

        return node;
    }

    function stats(id, records) {
        const target = $(id);

        target.replaceChildren();

        records.forEach(([name, value]) => {
            const node = el("div", "ow-land-stat");

            node.append(
                el("span", "", name),
                el("strong", "", value)
            );

            target.appendChild(node);
        });
    }

    function list(id, records, renderer, emptyText) {
        const target = $(id);

        target.replaceChildren();

        records.forEach(record => {
            target.appendChild(renderer(record));
        });

        if (!records.length)
            target.appendChild(
                el("div", "ow-land-empty", emptyText)
            );
    }

    const matches = (record, query) =>
        JSON.stringify(record).toLowerCase()
            .includes(query.toLowerCase());

    const sum = (records, key) =>
        records.reduce(
            (total, record) => total + Number(record[key] || 0),
            0
        );

    function paymentHistory(kind, id) {
        return state.payments.filter(p =>
            String(p[`${kind}_id`]) === String(id)
        );
    }

    function printDocument(title, lines) {
        const popup = window.open("", "_blank");

        if (!popup) {
            window.alert("Allow pop-ups to print this document.");
            return;
        }

        popup.opener = null;
        popup.document.title = title;

        popup.document.body.style.cssText =
            "font-family:Arial,sans-serif;padding:35px;color:#163d2b";

        const content = popup.document.createElement("pre");

        content.style.cssText =
            "white-space:pre-wrap;font:15px/1.7 Arial,sans-serif";

        content.textContent = lines.join("\n");

        popup.document.body.appendChild(content);

        popup.focus();
        popup.print();
    }

    function printInvoice(sale) {
        const items = state.sale_items.filter(i =>
            i.sale_id === sale.sale_id
        );

        printDocument(`OpenWeed Invoice ${sale.invoice_number}`, [
            "OPENWEED — AGRICULTURAL SALES INVOICE",
            "",
            `Invoice: ${sale.invoice_number}`,
            `Farm: ${sale.farm_name}`,
            `Buyer: ${sale.buyer_name}`,
            `Sale Date: ${sale.sale_date}`,
            "",
            ...items.map(i =>
                `${i.item_name} | ${i.quantity} ${i.unit} | ` +
                `${money(i.unit_price)} per ${i.unit} | ${money(i.gross_amount)}`
            ),
            "",
            `Gross Revenue: ${money(sale.gross_amount)}`,
            `Commission: ${money(sale.commission)}`,
            `Transport Deduction: ${money(sale.transport_deduction)}`,
            `Other Deductions: ${money(sale.other_deductions)}`,
            `Net Revenue: ${money(sale.net_amount)}`,
            `Received: ${money(sale.amount_received)}`,
            `Outstanding: ${money(sale.outstanding_amount)}`,
            `Due Date: ${sale.payment_due_date || "Not specified"}`,
            `Status: ${pretty(sale.status)}`,
            `Deduction Details: ${sale.deduction_notes || "None"}`,
            `Notes: ${sale.notes || "None"}`,
            "",
            "Generated by OpenWeed."
        ]);
    }

    function printStatement(record) {
        const payments = paymentHistory(
            record.source_type, record.source_id
        );

        printDocument("OpenWeed Account Statement", [
            "OPENWEED — TRANSACTION STATEMENT",
            "",
            `Reference: ${record.source_type} #${record.source_id}`,
            `Farm: ${record.farm_name}`,
            `Contact: ${record.contact_name || "Not specified"}`,
            `Description: ${record.description || ""}`,
            `Balance Type: ${pretty(record.balance_type)}`,
            `Original Amount: ${money(record.original_amount)}`,
            `Settled Amount: ${money(record.settled_amount)}`,
            `Outstanding: ${money(record.outstanding_amount)}`,
            `Due Date: ${record.due_date || "Not specified"}`,
            "",
            "PAYMENT HISTORY",
            ...payments.map(p =>
                `${p.payment_date} | ${pretty(p.direction)} | ` +
                `${money(p.allocated_amount)} | ${pretty(p.payment_method)}`
            ),
            "",
            "Generated by OpenWeed."
        ]);
    }

    function renderPayments(page) {
        const records = page === "trading"
            ? state.payments.filter(p => p.sale_id)
            : state.payments;

        list(
            `ow-biz-${page}-payments`,
            records,
            payment => card(
                `Payment #${payment.payment_id}`,
                [
                    payment.contact_name,
                    payment.payment_date,
                    pretty(payment.direction),
                    pretty(payment.payment_method),
                    payment.reference_number,
                    payment.sale_id ? `Sale #${payment.sale_id}` : "",
                    payment.expense_id ? `Expense #${payment.expense_id}` : "",
                    payment.loan_id ? `Loan #${payment.loan_id}` : ""
                ],
                money(payment.allocated_amount)
            ),
            "No payments recorded."
        );
    }

    function renderTrading() {
        const sales = state.sales.filter(s => s.status === "posted");

        stats("ow-biz-trading-stats", [
            ["Gross Sales", money(sum(sales, "gross_amount"))],
            ["Net Sales", money(sum(sales, "net_amount"))],
            ["Payments Received", money(sum(sales, "amount_received"))],
            ["Outstanding Sales", money(sum(sales, "outstanding_amount"))]
        ]);

        const query = $("ow-biz-trading-search").value;

        list(
            "ow-biz-trading-list",
            state.sales.filter(s => matches(s, query)),
            sale => {
                const items = state.sale_items.filter(i =>
                    i.sale_id === sale.sale_id
                );

                const node = card(
                    sale.invoice_number,
                    [
                        sale.buyer_name,
                        sale.farm_name,
                        sale.sale_date,
                        ...items.map(i =>
                            `${i.item_name} — ${i.quantity} ${i.unit}`
                        ),
                        `Gross: ${money(sale.gross_amount)}`,
                        `Commission: ${money(sale.commission)}`,
                        `Transport Deduction: ${money(sale.transport_deduction)}`,
                        `Other Deductions: ${money(sale.other_deductions)}`,
                        `Received: ${money(sale.amount_received)}`,
                        `Outstanding: ${money(sale.outstanding_amount)}`,
                        pretty(sale.status)
                    ],
                    money(sale.net_amount)
                );

                const entry = state.ledger.find(l =>
                    l.source_type === "sale" &&
                    l.source_id === sale.sale_id
                );

                if (entry && Number(entry.outstanding_amount) > 0)
                    node.appendChild(button(
                        "Record Payment",
                        () => paymentForm("trading", entry),
                        true
                    ));

                node.appendChild(
                    button("Print Invoice", () => printInvoice(sale))
                );

                return node;
            },
            "No sales recorded."
        );

        list(
            "ow-biz-trading-secondary",
            state.contacts,
            contact => card(
                contact.contact_name,
                [
                    pretty(contact.contact_type),
                    contact.business_name,
                    contact.phone,
                    contact.address
                ]
            ),
            "No business contacts."
        );

        renderPayments("trading");
    }

    function renderLedger() {
        const receivables = state.ledger.filter(l =>
            l.balance_type === "receivable" &&
            Number(l.outstanding_amount) > 0
        );

        const payables = state.ledger.filter(l =>
            l.balance_type === "payable" &&
            Number(l.outstanding_amount) > 0
        );

        stats("ow-biz-ledger-stats", [
            ["Total Receivables", money(sum(receivables, "outstanding_amount"))],
            ["Total Payables", money(sum(payables, "outstanding_amount"))],
            ["Outstanding Borrowed Loans", money(sum(
                state.loans.filter(l => l.loan_type === "borrowed"),
                "outstanding_amount"
            ))],
            ["Outstanding Lent Loans", money(sum(
                state.loans.filter(l => l.loan_type === "lent"),
                "outstanding_amount"
            ))]
        ]);

        const query = $("ow-biz-ledger-search").value;
        const filter = $("ow-ledger-filter").value;

        const records = state.ledger.filter(record =>
            matches(record, query) &&
            (
                !filter ||
                record.balance_type === filter ||
                record.payment_status === filter
            )
        );

        list(
            "ow-biz-ledger-list",
            records,
            record => {
                const node = card(
                    record.description ||
                        `${pretty(record.source_type)} #${record.source_id}`,
                    [
                        record.contact_name,
                        record.farm_name,
                        pretty(record.source_type),
                        pretty(record.balance_type),
                        `Original: ${money(record.original_amount)}`,
                        `Settled: ${money(record.settled_amount)}`,
                        `Due: ${record.due_date || "Not specified"}`
                    ],
                    money(record.outstanding_amount)
                );

                node.appendChild(el(
                    "span",
                    "ow-land-tag" +
                        (record.payment_status === "settled" ? "" : " leased"),
                    pretty(record.payment_status)
                ));

                if (Number(record.outstanding_amount) > 0)
                    node.appendChild(button(
                        "Record Payment",
                        () => paymentForm("ledger", record),
                        true
                    ));

                node.appendChild(button(
                    "Print Statement",
                    () => printStatement(record)
                ));

                return node;
            },
            "No matching ledger records."
        );

        list(
            "ow-biz-ledger-secondary",
            state.loans,
            loan => {
                const node = card(
                    loan.contact_name,
                    [
                        pretty(loan.loan_type),
                        loan.farm_name,
                        loan.purpose,
                        `Principal: ${money(loan.principal_amount)}`,
                        `Repaid: ${money(loan.repaid_amount)}`,
                        `Due: ${loan.due_date || "Not specified"}`
                    ],
                    money(loan.outstanding_amount)
                );

                const entry = state.ledger.find(l =>
                    l.source_type === "loan" &&
                    l.source_id === loan.loan_id
                );

                if (entry && Number(entry.outstanding_amount) > 0)
                    node.appendChild(button(
                        "Record Repayment",
                        () => paymentForm("ledger", entry),
                        true
                    ));

                return node;
            },
            "No loans registered."
        );

        renderPayments("ledger");
    }

    async function load() {
        const [
            business, operations, farms, plots, seasons
        ] = await Promise.all([
            api.request("/business"),
            api.request("/operations"),
            api.request("/farms"),
            api.request("/plots"),
            api.request("/seasons")
        ]);

        Object.assign(state, business, {
            contacts: operations.contacts,
            inventory: operations.inventory,
            farms: farms.farms,
            plots: plots.plots,
            seasons: seasons.seasons,
            ready: true
        });

        renderTrading();
        renderLedger();
    }

    async function refresh(page) {
        if (state.busy) return;

        state.busy = true;

        message(page, "Loading financial records...");

        try {
            await load();

            message(page, "Records are up to date.");

        } catch (error) {
            state.ready = false;
            message(page, errorText(error), true);

        } finally {
            state.busy = false;
        }
    }

    $("ow-biz-trading-tools").append(
        button("Refresh", () => refresh("trading")),
        button("Add Sale", saleForm, true),
        button("Add Contact", () => contactForm("trading"))
    );

    $("ow-biz-ledger-tools").append(
        button("Refresh", () => refresh("ledger")),
        button("Add Loan", loanForm, true),
        button("Add Contact", () => contactForm("ledger"))
    );

    $("ow-biz-trading-search").addEventListener(
        "input", renderTrading
    );

    $("ow-biz-ledger-search").addEventListener(
        "input", renderLedger
    );

    $("ow-ledger-filter").addEventListener(
        "change", renderLedger
    );

    for (const [key, page] of Object.entries(pages)) {
        let previous = false;

        const observer = new MutationObserver(() => {
            const active = page.classList.contains("active");

            if (active && !previous) refresh(key);

            previous = active;
        });

        observer.observe(page, {
            attributes: true,
            attributeFilter: ["class"]
        });

        if (page.classList.contains("active")) {
            previous = true;
            refresh(key);
        }
    }

})();
