
/* OpenWeed Expenses and Inventory */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const $ = id => document.getElementById(id);

    const pages = {
        expenses: $("page-expenses"),
        inventory: $("page-inventory")
    };

    if (!pages.expenses || !pages.inventory) return;

    const state = {
        farms: [],
        plots: [],
        seasons: [],
        crops: [],
        contacts: [],
        categories: [],
        items: [],
        expenses: [],
        inventory: [],
        movements: [],
        ready: false,
        busy: false
    };

    const money = value => new Intl.NumberFormat("en-PK", {
        style: "currency",
        currency: "PKR",
        currencyDisplay: "code"
    }).format(Number(value || 0));

    const quantity = value => new Intl.NumberFormat("en-PK", {
        maximumFractionDigits: 3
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

    function el(tag, className = "", text = "") {
        const node = document.createElement(tag);

        node.className = className;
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
        const target = $(`ow-${page}-message`);

        target.textContent = text;

        target.className =
            "ow-land-message " + (error ? "error" : "success");
    }

    function errorText(error) {
        if (typeof error.detail === "string") {
            return error.detail;
        }

        if (error.status === 422) {
            return "Invalid information. Check all entered values.";
        }

        if (error.status === 409) {
            return "Operation conflicts with existing records.";
        }

        return "Operation could not be confirmed. Refresh before retrying.";
    }

    function post(endpoint, data) {
        return api.request(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });
    }

    pages.expenses.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Expenses</h1>
                    <p>Record agricultural costs and supplier payments.</p>
                </div>
            </div>

            <div class="ow-land-actions"
                id="ow-expenses-tools"></div>

            <div class="ow-land-stats"
                id="ow-expenses-stats"></div>

            <div class="ow-land-message"
                id="ow-expenses-message" role="status">
                Loading expenses...
            </div>

            <section class="ow-land-panel"
                id="ow-expenses-form" hidden></section>

            <section class="ow-land-panel">
                <div class="ow-land-section-heading">
                    <h2>Expense Records</h2>
                    <div class="ow-land-field">
                        <input id="ow-expenses-search"
                            placeholder="Search expenses"
                            aria-label="Search expenses">
                    </div>
                </div>

                <div class="ow-land-grid"
                    id="ow-expenses-list"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Business Contacts</h2>
                <div class="ow-land-grid"
                    id="ow-contact-list"></div>
            </section>
        </div>
    `;

    pages.inventory.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Inventory</h1>
                    <p>Manage agricultural supplies and harvested crops.</p>
                </div>
            </div>

            <div class="ow-land-actions"
                id="ow-inventory-tools"></div>

            <div class="ow-land-stats"
                id="ow-inventory-stats"></div>

            <div class="ow-land-message"
                id="ow-inventory-message" role="status">
                Loading inventory...
            </div>

            <section class="ow-land-panel"
                id="ow-inventory-form" hidden></section>

            <section class="ow-land-panel">
                <div class="ow-land-section-heading">
                    <h2>Stock Records</h2>
                    <div class="ow-land-field">
                        <input id="ow-inventory-search"
                            placeholder="Search inventory"
                            aria-label="Search inventory">
                    </div>
                </div>

                <div class="ow-land-grid"
                    id="ow-inventory-list"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Stock Movement History</h2>
                <p>Latest 200 stock movements.</p>
                <div class="ow-land-grid"
                    id="ow-movement-list"></div>
            </section>
        </div>
    `;

    function field(name, label, type = "text", extra = {}) {
        return {name, label, type, ...extra};
    }

    function choose(records, id, label) {
        return records.map(record => [
            String(record[id]),
            label(record)
        ]);
    }

    const farmChoices = () => choose(
        state.farms, "farm_id", f => f.farm_name
    );

    const contactChoices = () => choose(
        state.contacts, "contact_id",
        c => `${c.contact_name} — ${pretty(c.contact_type)}`
    );

    const categoryChoices = () => choose(
        state.categories, "category_id",
        c => c.category_name
    );

    const paymentMethods = [
        ["cash", "Cash"],
        ["bank_transfer", "Bank Transfer"],
        ["mobile_wallet", "Mobile Wallet"],
        ["cheque", "Cheque"],
        ["other", "Other"]
    ];

    function noteField() {
        return field("notes", "Notes", "textarea", {
            maxLength: 5000
        });
    }

    function farmField() {
        return field("farm_id", "Farm", "select", {
            required: true,
            choices: farmChoices,
            value: state.farms.length === 1
                ? String(state.farms[0].farm_id) : ""
        });
    }

    function landFields(fixedFarm = null, cropId = null) {
        return [
            field("plot_id", "Agricultural Plot", "select", {
                choices: values => choose(
                    state.plots.filter(p =>
                        String(p.farm_id) ===
                        String(fixedFarm || values.farm_id)
                    ),
                    "plot_id", p => p.plot_name
                )
            }),

            field("season_id", "Crop Season", "select", {
                choices: values => choose(
                    state.seasons.filter(s =>
                        String(s.plot_id) === values.plot_id &&
                        s.status !== "cancelled" &&
                        (
                            cropId === null ||
                            String(s.crop_id) === String(cropId)
                        )
                    ),
                    "season_id",
                    s => `${s.crop_name} — ${s.season_name}`
                )
            })
        ];
    }

    function paymentFields() {
        return [
            field("paid_amount", "Amount Paid (PKR)", "number", {
                required: true, min: 0,
                step: "0.01", value: "0"
            }),

            field("payment_method", "Payment Method", "select", {
                required: true,
                choices: paymentMethods,
                value: "cash"
            })
        ];
    }

    function expenseFields(purchase = false, item = null) {
        return [
            ...(!purchase ? [farmField(), ...landFields()] : []),

            field("category_id", "Expense Category", "select", {
                required: true,
                choices: categoryChoices
            }),

            field("item_id", "Expense Item", "select", {
                choices: values => choose(
                    state.items.filter(i =>
                        String(i.category_id) === values.category_id
                    ),
                    "item_id", i => i.item_name
                )
            }),

            field("contact_id", "Supplier / Contact", "select", {
                choices: contactChoices
            }),

            field("expense_date", "Expense Date", "date", {
                required: true, value: today(), max: today()
            }),

            field("description", "Description", "text", {
                required: true,
                maxLength: 255,
                value: item ? `Purchase of ${item.item_name}` : ""
            }),

            field("quantity",
                purchase ? `Quantity (${item.base_unit})` : "Quantity",
                "number", {
                    required: true,
                    min: "0.001",
                    step: "0.001",
                    value: "1"
                }
            ),

            ...(!purchase ? [
                field("unit", "Unit", "text", {
                    required: true,
                    maxLength: 30,
                    value: "item"
                })
            ] : []),

            field("unit_price", "Unit Price (PKR)", "number", {
                required: true,
                min: 0,
                step: "0.0001"
            }),

            field("payment_due_date", "Payment Due Date", "date"),

            ...paymentFields(),
            noteField()
        ];
    }

    function closeForm(page) {
        const panel = $(`ow-${page}-form`);

        panel.hidden = true;
        panel.replaceChildren();
    }

    function openForm(
        page,
        heading,
        fields,
        endpoint,
        transform = data => data,
        useToken = false
    ) {
        if (!state.ready || state.busy) return;

        const panel = $(`ow-${page}-form`);

        panel.replaceChildren();

        const header = el("div", "ow-land-section-heading");

        header.append(
            el("h2", "", heading),
            button("Cancel", () => closeForm(page))
        );

        panel.appendChild(header);

        const form = el("form", "ow-land-form");
        const controls = new Map();

        const token = useToken ? crypto.randomUUID() : null;

        function values() {
            return Object.fromEntries(new FormData(form));
        }

        for (const spec of fields) {
            const wrapper = el(
                "div",
                "ow-land-field" +
                (spec.type === "textarea" ? " ow-land-full" : "")
            );

            const input = document.createElement(
                spec.type === "select" ? "select" :
                spec.type === "textarea" ? "textarea" : "input"
            );

            input.name = spec.name;
            input.id = `ow-${page}-field-${spec.name}`;

            if (input.tagName === "INPUT") {
                input.type = spec.type;
            }

            input.required = Boolean(spec.required);

            if (spec.min !== undefined) input.min = spec.min;
            if (spec.max !== undefined) input.max = spec.max;
            if (spec.step !== undefined) input.step = spec.step;
            if (spec.maxLength) input.maxLength = spec.maxLength;

            if (spec.type !== "select") {
                input.value = spec.value ?? "";
            }

            const label = el("label", "", spec.label);

            label.htmlFor = input.id;

            wrapper.append(label, input);
            form.appendChild(wrapper);

            controls.set(spec.name, input);
        }

        function refreshChoices(initial = false) {
            for (const spec of fields) {
                if (spec.type !== "select") continue;

                const select = controls.get(spec.name);

                const previous = initial
                    ? String(spec.value ?? "")
                    : select.value;

                const choices = typeof spec.choices === "function"
                    ? spec.choices(values())
                    : spec.choices;

                select.replaceChildren(
                    new Option(
                        spec.required
                            ? "Select an option"
                            : "Not specified",
                        ""
                    )
                );

                choices.forEach(([value, label]) => {
                    select.appendChild(new Option(label, value));
                });

                if (Array.from(select.options).some(
                    option => option.value === previous
                )) {
                    select.value = previous;
                }
            }
        }

        refreshChoices(true);

        form.addEventListener("change", () => {
            refreshChoices();

            if (controls.has("item_id") && controls.has("unit")) {
                const selected = state.items.find(i =>
                    String(i.item_id) === controls.get("item_id").value
                );

                if (selected?.default_unit) {
                    controls.get("unit").value = selected.default_unit;
                }
            }
        });

        const summary = el("div", "ow-land-message ow-land-full");

        if (
            controls.has("quantity") &&
            controls.has("unit_price")
        ) {
            function updateTotal() {
                const total =
                    Number(controls.get("quantity").value || 0) *
                    Number(controls.get("unit_price").value || 0);

                summary.textContent =
                    `Estimated total: ${money(total)}`;
            }

            form.addEventListener("input", updateTotal);

            updateTotal();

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

                if (key.endsWith("_id") && data[key] !== null) {
                    data[key] = Number(data[key]);
                }
            }

            if (token) data.token = token;

            let result;

            try {
                result = transform(data);
            } catch (error) {
                message(page, error.message, true);
                return;
            }

            state.busy = true;

            submit.disabled = true;

            let saved = false;

            try {
                await post(endpoint, result);

                saved = true;

                closeForm(page);

                await load();

                message(page, `${heading}: saved successfully.`);

            } catch (error) {
                if (saved) {
                    state.ready = false;
                    message(
                        page,
                        "Record saved. Refresh to retrieve updated records.",
                        true
                    );
                } else {
                    if (!error.status || error.status >= 500) {
                        state.ready = false;
                    }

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

    function expenseForm() {
        openForm(
            "expenses",
            "Register Expense",
            expenseFields(),
            "/expenses",
            data => data,
            true
        );
    }

    function contactForm() {
        openForm(
            "expenses",
            "Register Business Contact",
            [
                field("contact_name", "Contact Name", "text", {
                    required: true, maxLength: 150
                }),

                field("contact_type", "Contact Type", "select", {
                    required: true,
                    value: "supplier",
                    choices: [
                        ["supplier", "Supplier"],
                        ["buyer", "Buyer"],
                        ["commission_agent", "Commission Agent"],
                        ["landlord", "Landlord"],
                        ["market", "Market"],
                        ["ginning_factory", "Ginning Factory"],
                        ["sugar_mill", "Sugar Mill"],
                        ["other", "Other"]
                    ]
                }),

                field("business_name", "Business Name", "text", {
                    maxLength: 150
                }),

                field("phone", "Phone", "tel", {
                    maxLength: 30
                }),

                field("address", "Address", "textarea", {
                    maxLength: 5000
                }),

                noteField()
            ],
            "/contacts"
        );
    }

    function paymentForm(expense) {
        openForm(
            "expenses",
            `Record Payment — ${expense.description}`,
            [
                field("amount", "Payment Amount (PKR)", "number", {
                    required: true,
                    min: "0.01",
                    max: expense.outstanding_amount,
                    step: "0.01",
                    value: expense.outstanding_amount
                }),

                field("payment_method", "Payment Method", "select", {
                    required: true,
                    choices: paymentMethods,
                    value: "cash"
                }),

                field("reference_number", "Reference Number", "text", {
                    maxLength: 150
                }),

                noteField()
            ],
            `/expenses/${expense.expense_id}/payment`,
            data => data,
            true
        );
    }

    function itemForm(harvested = false) {
        openForm(
            "inventory",
            harvested
                ? "Register Harvested Crop"
                : "Register Supply",
            [
                farmField(),

                field("item_name", "Item Name", "text", {
                    required: true, maxLength: 150
                }),

                ...(harvested ? [
                    field("crop_id", "Crop", "select", {
                        required: true,
                        choices: () => choose(
                            state.crops, "crop_id", c => c.crop_name
                        )
                    })
                ] : [
                    field("category", "Category", "select", {
                        required: true,
                        choices: [
                            ["seeds", "Seeds"],
                            ["fertilizers", "Fertilizers"],
                            ["herbicides", "Herbicides"],
                            ["pesticides", "Pesticides"],
                            ["fuel", "Fuel"],
                            ["equipment", "Equipment"],
                            ["packaging", "Packaging"],
                            ["other", "Other"]
                        ]
                    }),

                    field("base_unit", "Stock Unit", "select", {
                        required: true,
                        choices: [
                            ["kg", "Kilogram"],
                            ["litre", "Litre"],
                            ["piece", "Piece"]
                        ]
                    })
                ]),

                field("minimum_stock", "Minimum Stock", "number", {
                    required: true,
                    min: 0,
                    step: "0.001",
                    value: "0"
                }),

                field("storage_location", "Storage Location", "text", {
                    maxLength: 150
                }),

                noteField()
            ],
            "/inventory",
            data => ({
                ...data,
                inventory_type: harvested ? "harvested_crop" : "supply",
                ...(harvested ? {
                    category: "harvested_crop",
                    base_unit: "kg"
                } : {
                    crop_id: null
                })
            })
        );
    }

    function purchaseForm(item) {
        openForm(
            "inventory",
            `Purchase Stock — ${item.item_name}`,
            expenseFields(true, item),
            "/inventory/purchase",
            data => ({
                ...data,
                farm_id: item.farm_id,
                inventory_id: item.inventory_id,
                unit: item.base_unit,
                plot_id: null,
                season_id: null
            }),
            true
        );
    }

    function movementForm(item) {
        const harvested =
            item.inventory_type === "harvested_crop";

        const locations = landFields(
            item.farm_id,
            harvested ? item.crop_id : null
        );

        if (harvested) {
            locations.forEach(spec => {
                spec.required = true;
            });
        }

        openForm(
            "inventory",
            `Stock Movement — ${item.item_name}`,
            [
                field("movement_type", "Movement Type", "select", {
                    required: true,
                    choices: harvested ? [
                        ["harvest", "Harvest"],
                        ["wastage", "Wastage"],
                        ["adjustment_out", "Stock Reduction"]
                    ] : [
                        ["opening_stock", "Opening Stock"],
                        ["consumption", "Consumption"],
                        ["wastage", "Wastage"],
                        ["adjustment_in", "Stock Increase"],
                        ["adjustment_out", "Stock Reduction"]
                    ]
                }),

                field("quantity",
                    `Quantity (${item.base_unit})`,
                    "number", {
                        required: true,
                        min: "0.001",
                        step: "0.001"
                    }
                ),

                ...locations,

                ...(!harvested ? [
                    field(
                        "unit_cost",
                        "Unit Cost — Opening / Adjustment Only",
                        "number", {
                            required: true,
                            min: 0,
                            step: "0.0001",
                            value: "0"
                        }
                    )
                ] : []),

                noteField()
            ],
            "/inventory/movement",
            data => ({
                ...data,
                inventory_id: item.inventory_id,
                ...(harvested ? {unit_cost: "0"} : {})
            }),
            true
        );
    }

    function stats(id, entries) {
        const target = $(id);

        target.replaceChildren();

        entries.forEach(([label, value]) => {
            const card = el("div", "ow-land-stat");

            card.append(
                el("span", "", label),
                el("strong", "", value)
            );

            target.appendChild(card);
        });
    }

    function list(id, records, renderer, emptyText) {
        const target = $(id);

        target.replaceChildren();

        records.forEach(record => {
            target.appendChild(renderer(record));
        });

        if (!records.length) {
            target.appendChild(
                el("div", "ow-land-empty", emptyText)
            );
        }
    }

    function card(title, lines, amount = null) {
        const target = el("article", "ow-land-card");

        target.appendChild(el("h3", "", title));

        if (amount !== null) {
            target.appendChild(
                el("strong", "ow-land-area", amount)
            );
        }

        lines.filter(Boolean).forEach(text => {
            target.appendChild(el("p", "", text));
        });

        return target;
    }

    function actions(target, ...buttons) {
        const row = el("div", "ow-land-actions");

        row.append(...buttons);
        target.appendChild(row);
    }

    function matches(record, search) {
        return JSON.stringify(record)
            .toLowerCase()
            .includes(search.toLowerCase());
    }

    function renderExpenses() {
        const active = state.expenses.filter(
            e => e.status === "active"
        );

        const sum = key => active.reduce(
            (total, e) => total + Number(e[key] || 0),
            0
        );

        stats("ow-expenses-stats", [
            ["Recorded Purchases & Expenses", money(sum("total_amount"))],
            ["Payments Made", money(sum("amount_paid"))],
            ["Outstanding Payables", money(sum("outstanding_amount"))],
            ["Expense Records", active.length]
        ]);

        const search = $("ow-expenses-search").value;

        list(
            "ow-expenses-list",
            state.expenses.filter(e => matches(e, search)),
            expense => {
                const outstanding =
                    Number(expense.outstanding_amount || 0);

                const target = card(
                    expense.description,
                    [
                        `${expense.farm_name} — ${expense.plot_name || "Farm level"}`,
                        expense.expense_date,
                        expense.category_name,
                        expense.item_name,
                        pretty(expense.accounting_type),
                        expense.contact_name,
                        `${quantity(expense.quantity)} ${expense.unit}`,
                        `Paid: ${money(expense.amount_paid)}`,
                        `Outstanding: ${money(outstanding)}`,
                        `Due: ${expense.payment_due_date || "Not specified"}`,
                        expense.notes
                    ],
                    money(expense.total_amount)
                );

                target.appendChild(
                    el(
                        "span",
                        "ow-land-tag" + (outstanding > 0 ? " leased" : ""),
                        expense.status === "voided"
                            ? "Voided"
                            : outstanding <= 0
                                ? "Paid"
                                : Number(expense.amount_paid) > 0
                                    ? "Partially Paid"
                                    : "Unpaid"
                    )
                );

                if (expense.status === "active" && outstanding > 0) {
                    actions(
                        target,
                        button(
                            "Record Payment",
                            () => paymentForm(expense),
                            true
                        )
                    );
                }

                return target;
            },
            "No expense records."
        );

        list(
            "ow-contact-list",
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
            "No business contacts registered."
        );
    }

    function renderInventory() {
        const supplies = state.inventory.filter(
            item => item.inventory_type === "supply"
        );

        const harvested = state.inventory.filter(
            item => item.inventory_type === "harvested_crop"
        );

        const low = supplies.filter(item =>
            Number(item.stock_quantity) <= Number(item.minimum_stock)
        );

        stats("ow-inventory-stats", [
            ["Inventory Items", state.inventory.length],
            ["Supply Items", supplies.length],
            ["Harvested Crop Stock", quantity(
                harvested.reduce(
                    (sum, item) => sum + Number(item.stock_quantity), 0
                )
            ) + " kg"],
            ["Low Stock Alerts", low.length]
        ]);

        const search = $("ow-inventory-search").value;

        list(
            "ow-inventory-list",
            state.inventory.filter(i => matches(i, search)),
            item => {
                const target = card(
                    item.item_name,
                    [
                        item.farm_name,
                        pretty(item.category),
                        `Minimum stock: ${quantity(item.minimum_stock)} ${item.base_unit}`,
                        item.storage_location,
                        item.notes
                    ],
                    `${quantity(item.stock_quantity)} ${item.base_unit}`
                );

                if (
                    item.inventory_type === "supply" &&
                    Number(item.stock_quantity) <= Number(item.minimum_stock)
                ) {
                    target.appendChild(
                        el("span", "ow-land-tag leased", "Low Stock")
                    );
                }

                if (item.inventory_type === "supply") {
                    actions(
                        target,
                        button(
                            "Purchase Stock",
                            () => purchaseForm(item),
                            true
                        ),
                        button(
                            "Stock Movement",
                            () => movementForm(item)
                        )
                    );
                } else {
                    actions(
                        target,
                        button(
                            "Record Harvest / Movement",
                            () => movementForm(item),
                            true
                        )
                    );
                }

                return target;
            },
            "No inventory items registered."
        );

        list(
            "ow-movement-list",
            state.movements,
            movement => card(
                movement.item_name,
                [
                    movement.farm_name,
                    pretty(movement.movement_type),
                    String(movement.movement_date).replace("T", " "),
                    movement.plot_name,
                    `Recorded movement value: ${money(movement.total_value)}`,
                    movement.notes
                ],
                `${quantity(movement.quantity)} ${movement.base_unit}`
            ),
            "No stock movements recorded."
        );
    }

    async function load() {
        const [
            operations, farms, plots, seasons, crops
        ] = await Promise.all([
            api.request("/operations"),
            api.request("/farms"),
            api.request("/plots"),
            api.request("/seasons"),
            api.request("/crops")
        ]);

        Object.assign(state, operations, {
            farms: farms.farms,
            plots: plots.plots,
            seasons: seasons.seasons,
            crops: crops.crops,
            ready: true
        });

        renderExpenses();
        renderInventory();
    }

    async function refresh(page) {
        if (state.busy) return;

        state.busy = true;

        message(page, "Loading records...");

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

    $("ow-expenses-tools").append(
        button("Refresh", () => refresh("expenses")),
        button("Add Expense", expenseForm, true),
        button("Add Contact", contactForm)
    );

    $("ow-inventory-tools").append(
        button("Refresh", () => refresh("inventory")),
        button("Add Supply", () => itemForm(false), true),
        button("Add Harvested Crop", () => itemForm(true), true)
    );

    $("ow-expenses-search").addEventListener(
        "input", renderExpenses
    );

    $("ow-inventory-search").addEventListener(
        "input", renderInventory
    );

    for (const [name, page] of Object.entries(pages)) {
        let previous = false;

        const observer = new MutationObserver(() => {
            const active = page.classList.contains("active");

            if (active && !previous) refresh(name);

            previous = active;
        });

        observer.observe(page, {
            attributes: true,
            attributeFilter: ["class"]
        });

        if (page.classList.contains("active")) {
            previous = true;
            refresh(name);
        }
    }

})();
