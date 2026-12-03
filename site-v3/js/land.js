
/* OpenWeed — Complete Land Management */

(() => {
    "use strict";

    const page = document.getElementById(
        "page-land-management"
    );

    if (!page) return;

    const api = window.OpenWeedAPI;

    const state = {
        farms: [],
        plots: [],
        crops: [],
        seasons: [],
        leases: [],
        archived: { farms: [], plots: [] },
        unit: "acre",
        ready: false,
        busy: false
    };

    const units = {
        acre: { factor: 1, label: "Acres" },
        kanal: { factor: 8, label: "Kanal" },
        marla: { factor: 160, label: "Marla" }
    };

    const $ = id => document.getElementById(id);

    const number = new Intl.NumberFormat("en-PK", {
        maximumFractionDigits: 6
    });

    const money = new Intl.NumberFormat("en-PK", {
        style: "currency",
        currency: "PKR",
        currencyDisplay: "code"
    });

    page.innerHTML = `
        <div class="ow-land">

            <div class="ow-land-heading">
                <div>
                    <h1>Land Management</h1>
                    <p>Manage agricultural land and crop history.</p>
                </div>
                <div class="ow-land-field">
                    <label for="ow-land-unit">Land Unit</label>
                    <select id="ow-land-unit">
                        <option value="acre">Acres</option>
                        <option value="kanal">Kanal</option>
                        <option value="marla">Marla</option>
                    </select>
                </div>
            </div>

            <div class="ow-land-actions" id="ow-land-tools"></div>

            <div class="ow-land-stats" id="ow-land-stats"></div>

            <div class="ow-land-message"
                 id="ow-land-message"
                 role="status">
                Loading records...
            </div>

            <section class="ow-land-panel"
                     id="ow-form-panel" hidden></section>

            <section class="ow-land-panel">
                <h2>Registered Farms</h2>
                <div class="ow-land-grid" id="ow-farm-list"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Agricultural Plots</h2>
                <div class="ow-land-grid" id="ow-plot-list"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Crop Seasons</h2>
                <div class="ow-land-grid" id="ow-season-list"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Lease Agreements</h2>
                <div class="ow-land-grid" id="ow-lease-list"></div>
            </section>

            <section class="ow-land-panel">
                <details>
                    <summary>
                        <strong>Archived Records</strong>
                        <span id="ow-archive-count"></span>
                    </summary>
                    <div class="ow-land-grid"
                         id="ow-archive-list"></div>
                </details>
            </section>

        </div>
    `;

    function element(tag, className = "", text = null) {

        const item = document.createElement(tag);

        if (className) item.className = className;

        if (text !== null && text !== undefined) {
            item.textContent = String(text);
        }

        return item;
    }

    function icons() {
        if (window.lucide) window.lucide.createIcons();
    }

    function message(text, type = "") {

        const target = $("ow-land-message");

        target.textContent = text;

        target.className =
            "ow-land-message" + (type ? ` ${type}` : "");
    }

    function area(value) {

        const unit = units[state.unit];

        return `${number.format(
            Number(value) * unit.factor
        )} ${unit.label}`;
    }

    function formatDate(value) {

        if (!value) return "Not specified";

        return new Date(
            `${value}T00:00:00`
        ).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    }

    function title(value) {

        return value
            ? value[0].toUpperCase() + value.slice(1)
            : "";
    }

    function button(
        label,
        handler,
        icon = null,
        primary = false,
        enabled = true
    ) {

        const item = element(
            "button",
            `ow-land-button${primary ? "" : " secondary"}`
        );

        item.type = "button";

        item.dataset.landControl = "true";

        item.dataset.allowed = enabled ? "true" : "false";

        if (icon) {

            const i = document.createElement("i");

            i.setAttribute("data-lucide", icon);

            item.appendChild(i);
        }

        item.appendChild(document.createTextNode(label));

        item.addEventListener("click", handler);

        return item;
    }

    function updateControls() {

        page.querySelectorAll(
            "[data-land-control]"
        ).forEach(control => {

            control.disabled =
                state.busy ||
                (
                    !state.ready &&
                    control.dataset.refresh !== "true"
                ) ||
                control.dataset.allowed === "false";

        });

        $("ow-land-unit").disabled =
            state.busy || !state.ready;

        $("ow-form-panel").querySelectorAll(
            "input, select, textarea, button"
        ).forEach(control => {

            control.disabled =
                state.busy || !state.ready;

        });
    }

    function card(name, description = "", status = "") {

        const item = element("article", "ow-land-card");

        const heading = element(
            "div", "ow-land-card-heading"
        );

        heading.appendChild(element("h3", "", name));

        if (status) {

            const tag = element(
                "span",
                "ow-land-tag" +
                (
                    ["Leased", "Planned", "Cancelled",
                     "Expired", "Upcoming", "Archived"]
                    .includes(status)
                    ? " leased"
                    : ""
                ),
                status
            );

            heading.appendChild(tag);
        }

        item.appendChild(heading);

        if (description) {

            item.appendChild(
                element("p", "", description)
            );
        }

        return item;
    }

    function detail(item, label, value) {

        item.appendChild(
            element(
                "p", "",
                `${label}: ${value ?? "Not specified"}`
            )
        );
    }

    function actions(item, ...buttons) {

        const row = element("div", "ow-land-actions");

        row.append(...buttons);

        item.appendChild(row);
    }

    function showList(id, records, renderer, emptyText) {

        const target = $(id);

        target.replaceChildren();

        if (!records.length) {

            target.appendChild(
                element("div", "ow-land-empty", emptyText)
            );

            return;
        }

        records.forEach(record => {

            target.appendChild(renderer(record));

        });
    }

    function showStatistics() {

        const total = state.plots.reduce(
            (sum, p) => sum + Number(p.area_acres),
            0
        );

        const owned = state.plots
            .filter(p => p.ownership_type === "owned")
            .reduce(
                (sum, p) => sum + Number(p.area_acres),
                0
            );

        const activePlots = new Set(
            state.plots.map(p => p.plot_id)
        );

        const cultivated = state.seasons
            .filter(s =>
                s.status === "growing" &&
                activePlots.has(s.plot_id)
            )
            .reduce(
                (sum, s) =>
                    sum + Number(s.cultivated_area_acres),
                0
            );

        const stats = [
            ["Total Land", area(total)],
            ["Owned Land", area(owned)],
            ["Leased Land", area(total - owned)],
            ["Cultivated Land", area(cultivated)],
            [
                "Uncultivated Land",
                area(Math.max(0, total - cultivated))
            ],
            ["Agricultural Plots", state.plots.length],
            ["Registered Farms", state.farms.length],
            [
                "Growing Seasons",
                state.seasons.filter(s =>
                    s.status === "growing" &&
                    activePlots.has(s.plot_id)
                ).length
            ]
        ];

        const target = $("ow-land-stats");

        target.replaceChildren();

        stats.forEach(([label, value]) => {

            const item = element("div", "ow-land-stat");

            item.append(
                element("span", "", label),
                element("strong", "", value)
            );

            target.appendChild(item);
        });
    }

    async function post(endpoint, payload = {}) {

        return api.request(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });
    }

    function errorMessage(error) {

        if (error.status === 409) {

            return "Operation blocked. Check linked records, "
                + "duplicate names, land area or overlapping dates.";
        }

        if (error.status === 422) {
            return "Invalid information. Check all form values.";
        }

        if (error.status === 404) {
            return "Record not found.";
        }

        if (error.status === 503) {
            return "Database unavailable.";
        }

        return error.status
            ? `Operation failed (${error.status}).`
            : "Unable to confirm the operation. Refresh before retrying.";
    }

    async function load() {

        const [
            farms, plots, crops, seasons, leases, archived
        ] = await Promise.all([

            api.request("/farms"),
            api.request("/plots"),
            api.request("/crops"),
            api.request("/seasons"),
            api.request("/leases"),
            api.request("/land/archived")

        ]);

        Object.assign(state, {

            farms: farms.farms,
            plots: plots.plots,
            crops: crops.crops,
            seasons: seasons.seasons,
            leases: leases.leases,
            archived,
            ready: true

        });

        render();
    }

    async function refresh() {

        if (state.busy) return;

        state.busy = true;

        updateControls();

        message("Loading land records...");

        try {

            if (!api) {
                throw new Error("API not available");
            }

            await load();

            message("Land records are up to date.", "success");

        } catch (error) {

            state.ready = false;

            message(
                "Unable to load management records. "
                + "Check the backend and refresh.",
                "error"
            );

            $("ow-land-stats").replaceChildren();

            [
                "ow-farm-list",
                "ow-plot-list",
                "ow-season-list",
                "ow-lease-list",
                "ow-archive-list"
            ].forEach(id => {

                $(id).replaceChildren(
                    element(
                        "div",
                        "ow-land-empty",
                        "Records unavailable."
                    )
                );

            });

            $("ow-archive-count").textContent = "";

        } finally {

            state.busy = false;
            updateControls();
        }
    }

    async function execute(operation, successText) {

        if (state.busy || !state.ready) return;

        state.busy = true;

        updateControls();

        message("Processing...");

        let committed = false;

        try {

            const result = await operation();

            if (result === false) {

                message("Operation cancelled.");

                return;
            }

            committed = true;

            closeForm();

            await load();

            message(successText, "success");

        } catch (error) {

            if (committed) {

                state.ready = false;

                message(
                    "Record saved, but refresh failed. "
                    + "Select Refresh.",
                    "error"
                );

            } else {

                if (!error.status || error.status >= 500) {

                    state.ready = false;
                }

                message(
                    errorMessage(error),
                    "error"
                );
            }

        } finally {

            state.busy = false;

            updateControls();

            if (page.classList.contains("active")) {

                $("ow-land-message").scrollIntoView({
                    block: "nearest"
                });
            }
        }
    }

    function save(endpoint, payload, text) {

        return execute(
            () => post(endpoint, payload),
            text
        );
    }

    function closeForm() {

        const panel = $("ow-form-panel");

        panel.hidden = true;

        panel.replaceChildren();
    }

    function field(name, label, options = {}) {

        return { name, label, ...options };
    }

    function openForm(
        heading,
        fields,
        endpoint,
        defaults = {},
        transform = payload => payload
    ) {

        if (!state.ready || state.busy) return;

        const panel = $("ow-form-panel");

        panel.replaceChildren();

        const top = element(
            "div", "ow-land-section-heading"
        );

        top.append(
            element("h2", "", heading),
            button("Cancel", closeForm)
        );

        panel.appendChild(top);

        const form = element("form", "ow-land-form");

        fields.forEach(spec => {

            const wrapper = element(
                "div",
                "ow-land-field" +
                (spec.type === "textarea"
                    ? " ow-land-full"
                    : "")
            );

            const label = element(
                "label", "", spec.label
            );

            const input = document.createElement(
                spec.options
                    ? "select"
                    : spec.type === "textarea"
                        ? "textarea"
                        : "input"
            );

            input.id = `ow-input-${spec.name}`;
            input.name = spec.name;

            label.htmlFor = input.id;

            if (spec.options) {

                if (spec.required) {

                    const placeholder = new Option(
                        "Select an option", ""
                    );

                    placeholder.disabled = true;

                    input.appendChild(placeholder);
                }

                spec.options.forEach(([value, text]) => {

                    input.appendChild(
                        new Option(text, value)
                    );

                });

            } else if (input.tagName === "INPUT") {

                input.type = spec.type || "text";
            }

            input.required = Boolean(spec.required);

            if (spec.maxLength) {
                input.maxLength = spec.maxLength;
            }

            if (spec.min !== undefined) {
                input.min = spec.min;
            }

            if (spec.max !== undefined) {
                input.max = spec.max;
            }

            if (spec.step !== undefined) {
                input.step = spec.step;
            }

            const value =
                defaults[spec.name] ?? spec.default ?? "";

            if (
                spec.options &&
                value !== "" &&
                !Array.from(input.options).some(
                    option => option.value === String(value)
                )
            ) {

                input.appendChild(
                    new Option(String(value), String(value))
                );
            }

            input.value = String(value);

            wrapper.append(label, input);

            form.appendChild(wrapper);
        });

        const saveRow = element("div", "ow-land-full");

        const submit = element(
            "button", "ow-land-button", "Save Record"
        );

        submit.type = "submit";

        saveRow.appendChild(submit);

        form.appendChild(saveRow);

        form.addEventListener("submit", async event => {

            event.preventDefault();

            const payload = {};

            for (const [key, value] of new FormData(form)) {

                payload[key] = String(value).trim() || null;
            }

            let converted;

            try {

                converted = transform(payload);

            } catch (error) {

                message(error.message, "error");

                return;
            }

            await save(
                endpoint,
                converted,
                `${heading}: saved successfully.`
            );
        });

        panel.appendChild(form);

        panel.hidden = false;

        updateControls();

        panel.scrollIntoView({ block: "nearest" });
    }

    function toAcres(value, unit) {

        const result = Number(value) / units[unit].factor;

        const rounded = result.toFixed(6);

        if (
            !Number.isFinite(result) ||
            Number(rounded) <= 0 ||
            Number(rounded) > 999999.999999
        ) {

            throw new Error(
                "Enter a valid positive land area."
            );
        }

        return rounded;
    }

    function landFields(label) {

        return [

            field("area", label, {
                type: "number",
                required: true,
                min: "0.000001",
                step: "any"
            }),

            field("area_unit", "Area Unit", {
                required: true,
                options: Object.entries(units).map(
                    ([key, value]) => [key, value.label]
                ),
                default: state.unit
            })

        ];
    }

    const farmOptions = () => state.farms.map(
        f => [f.farm_id, f.farm_name]
    );

    const plotOptions = (leasedOnly = false) =>

        state.plots
            .filter(p =>
                !leasedOnly ||
                p.ownership_type === "leased"
            )
            .map(p => [
                p.plot_id,
                `${p.farm_name} — ${p.plot_name} (${area(p.area_acres)})`
            ]);

    const notesField = () =>
        field("notes", "Notes", {
            type: "textarea",
            maxLength: 5000
        });

    function farmForm(record = null) {

        openForm(
            record ? "Edit Farm" : "Register Farm",
            [
                field("farm_name", "Farm Name", {
                    required: true, maxLength: 150
                }),
                field("village", "Village / Locality", {
                    maxLength: 100
                }),
                field("district", "District", {
                    maxLength: 100
                }),
                field("province", "Province", {
                    maxLength: 100
                }),
                notesField()
            ],
            record
                ? `/farms/${record.farm_id}/update`
                : "/farms",
            record || {}
        );
    }

    function plotForm(record = null) {

        const defaults = record ? {

            ...record,
            area: Number(record.area_acres)
                * units[state.unit].factor,
            area_unit: state.unit

        } : {

            farm_id: state.farms.length === 1
                ? state.farms[0].farm_id
                : "",
            ownership_type: "owned"

        };

        openForm(
            record ? "Edit Plot" : "Register Plot",
            [
                field("farm_id", "Farm", {
                    required: true,
                    options: record
                        ? [[record.farm_id, record.farm_name]]
                        : farmOptions()
                }),
                field("plot_name", "Plot Name", {
                    required: true, maxLength: 150
                }),
                ...landFields("Land Area"),
                field("ownership_type", "Ownership", {
                    required: true,
                    options: [
                        ["owned", "Owned"],
                        ["leased", "Leased"]
                    ]
                }),
                field("soil_type", "Soil Type", {
                    maxLength: 100
                }),
                field("irrigation_type", "Irrigation Type", {
                    maxLength: 100
                }),
                notesField()
            ],
            record
                ? `/plots/${record.plot_id}/update`
                : "/plots",
            defaults,
            payload => {

                payload.farm_id = Number(payload.farm_id);

                payload.area_acres = toAcres(
                    payload.area,
                    payload.area_unit
                );

                delete payload.area;
                delete payload.area_unit;

                return payload;
            }
        );
    }

    function cropForm() {

        openForm(
            "Register Custom Crop",
            [
                field("crop_name", "Crop Name", {
                    required: true, maxLength: 100
                }),
                field("scientific_name", "Scientific Name", {
                    maxLength: 150
                })
            ],
            "/crops"
        );
    }

    function seasonForm(plot = null) {

        openForm(
            "Register Crop Season",
            [
                field("plot_id", "Agricultural Plot", {
                    required: true,
                    options: plotOptions()
                }),
                field("crop_id", "Crop", {
                    required: true,
                    options: state.crops.map(
                        c => [c.crop_id, c.crop_name]
                    )
                }),
                field("season_name", "Season Name", {
                    required: true, maxLength: 100
                }),
                ...landFields("Cultivated Area"),
                field("sowing_date", "Sowing Date", {
                    type: "date", required: true
                }),
                field(
                    "expected_harvest_date",
                    "Expected Harvest",
                    { type: "date", required: true }
                ),
                field("status", "Status", {
                    required: true,
                    default: "planned",
                    options: [
                        ["planned", "Planned"],
                        ["growing", "Growing"]
                    ]
                }),
                notesField()
            ],
            "/seasons",
            plot ? {
                plot_id: plot.plot_id
            } : {},
            payload => {

                payload.plot_id = Number(payload.plot_id);
                payload.crop_id = Number(payload.crop_id);

                payload.cultivated_area_acres = toAcres(
                    payload.area,
                    payload.area_unit
                );

                delete payload.area;
                delete payload.area_unit;

                return payload;
            }
        );
    }

    function leaseForm(plot = null) {

        openForm(
            "Register Lease Agreement",
            [
                field("plot_id", "Leased Plot", {
                    required: true,
                    options: plotOptions(true)
                }),
                field("landlord_name", "Landlord Name", {
                    required: true, maxLength: 150
                }),
                field("landlord_phone", "Landlord Phone", {
                    type: "tel", maxLength: 30
                }),
                field("lease_amount", "Total Lease Amount (PKR)", {
                    type: "number",
                    min: "0",
                    max: "9999999999999.99",
                    step: "0.01",
                    required: true
                }),
                field("start_date", "Start Date", {
                    type: "date", required: true
                }),
                field("end_date", "End Date", {
                    type: "date", required: true
                }),
                field("payment_due_date", "Payment Due Date", {
                    type: "date"
                }),
                notesField()
            ],
            "/leases",
            plot ? { plot_id: plot.plot_id } : {},
            payload => {

                payload.plot_id = Number(payload.plot_id);

                return payload;
            }
        );
    }

    function changeSeason(season, status) {

        if (status === "harvested") {

            openForm(
                "Record Harvest",
                [
                    field(
                        "actual_harvest_date",
                        "Actual Harvest Date",
                        {
                            type: "date",
                            required: true,
                            min: season.sowing_date || ""
                        }
                    )
                ],
                `/seasons/${season.season_id}/status`,
                {},
                payload => ({
                    ...payload,
                    status: "harvested"
                })
            );

            return;
        }

        if (!window.confirm(
            `Change season status to ${status}?`
        )) return;

        save(
            `/seasons/${season.season_id}/status`,
            { status },
            "Crop season status updated."
        );
    }

    function archive(kind, id, name) {

        if (!window.confirm(
            `Archive "${name}"? Its history will be retained.`
        )) return;

        save(
            `/${kind}/${id}/archive`,
            {},
            "Record archived successfully."
        );
    }

    function restore(kind, id) {

        save(
            `/${kind}/${id}/restore`,
            {},
            "Record restored successfully."
        );
    }

    function remove(kind, id, name) {

        execute(async () => {

            const check = await api.request(
                `/land/${kind}/${id}/dependencies`
            );

            if (!check.can_delete) {

                const links = check.dependencies.map(
                    d => `${d.table.replaceAll("_", " ")}: ${d.count}`
                ).join("\n");

                window.alert(
                    "This record is protected from deletion.\n"
                    + (
                        check.protected_status
                            ? "Growing or harvested crop season.\n"
                            : ""
                    )
                    + links
                );

                return false;
            }

            if (!window.confirm(
                `Permanently delete "${name}"?\n\n`
                + "This action cannot be undone."
            )) return false;

            if (kind === "leases" && !window.confirm(
                "Confirm that no payments or expenses "
                + "were recorded separately for this agreement."
            )) return false;

            await post(
                `/land/${kind}/${id}/delete`
            );

            return true;

        }, "Record permanently deleted.");
    }

    function renderFarm(farm) {

        const item = card(
            farm.farm_name,
            [
                farm.village,
                farm.district,
                farm.province
            ].filter(Boolean).join(", ")
        );

        item.appendChild(
            element(
                "strong", "ow-land-area",
                area(farm.total_acres)
            )
        );

        detail(item, "Plots", farm.total_plots);

        if (farm.notes) detail(item, "Notes", farm.notes);

        actions(
            item,
            button("Edit", () => farmForm(farm), "pencil"),
            button("Archive", () => archive(
                "farms", farm.farm_id, farm.farm_name
            ), "archive"),
            button("Delete", () => remove(
                "farms", farm.farm_id, farm.farm_name
            ), "trash-2")
        );

        return item;
    }

    function renderPlot(plot) {

        const item = card(
            plot.plot_name,
            plot.farm_name,
            title(plot.ownership_type)
        );

        const visual = element("div", "ow-land-visual");

        const icon = document.createElement("i");

        icon.setAttribute("data-lucide", "layers");

        visual.appendChild(icon);

        item.prepend(visual);

        item.appendChild(
            element(
                "strong", "ow-land-area",
                area(plot.area_acres)
            )
        );

        const seasons = state.seasons.filter(
            s => s.plot_id === plot.plot_id
        );

        const leases = state.leases.filter(
            l => l.plot_id === plot.plot_id
        );

        const growing = seasons.filter(
            s => s.status === "growing"
        );

        const cultivated = growing.reduce(
            (sum, s) =>
                sum + Number(s.cultivated_area_acres),
            0
        );

        detail(item, "Cultivated", area(cultivated));

        detail(
            item,
            "Uncultivated",
            area(Math.max(
                0, Number(plot.area_acres) - cultivated
            ))
        );

        detail(item, "Current Crops",
            growing.map(s => s.crop_name).join(", ")
            || "None"
        );

        const details = element("details");

        details.appendChild(
            element("summary", "", "Plot Details & History")
        );

        detail(details, "Soil", plot.soil_type);
        detail(details, "Irrigation", plot.irrigation_type);

        if (plot.notes) {
            detail(details, "Notes", plot.notes);
        }

        details.appendChild(
            element("h3", "", "Crop History")
        );

        if (!seasons.length) {
            details.appendChild(
                element("p", "", "No crop history.")
            );
        }

        seasons.forEach(s => {

            details.appendChild(
                element(
                    "p", "",
                    `${s.season_name} — ${s.crop_name} | `
                    + `${area(s.cultivated_area_acres)} | `
                    + `${title(s.status)} | `
                    + `${formatDate(s.sowing_date)} — `
                    + `${formatDate(
                        s.actual_harvest_date ||
                        s.expected_harvest_date
                    )}`
                )
            );
        });

        details.appendChild(
            element("h3", "", "Lease History")
        );

        if (!leases.length) {
            details.appendChild(
                element("p", "", "No lease agreements.")
            );
        }

        leases.forEach(l => {

            details.appendChild(
                element(
                    "p", "",
                    `${l.landlord_name} | `
                    + `${money.format(l.lease_amount)} | `
                    + `${formatDate(l.start_date)} — `
                    + `${formatDate(l.end_date)}`
                )
            );
        });

        item.appendChild(details);

        actions(
            item,
            button("Edit", () => plotForm(plot), "pencil"),
            button("Add Season", () => seasonForm(plot), "sprout"),
            ...(plot.ownership_type === "leased"
                ? [
                    button(
                        "Add Lease",
                        () => leaseForm(plot),
                        "calendar"
                    )
                ]
                : []),
            button("Archive", () => archive(
                "plots", plot.plot_id, plot.plot_name
            ), "archive"),
            button("Delete", () => remove(
                "plots", plot.plot_id, plot.plot_name
            ), "trash-2")
        );

        return item;
    }

    function renderSeason(season) {

        const item = card(
            season.season_name,
            `${season.farm_name} — ${season.plot_name}`,
            title(season.status)
        );

        item.appendChild(
            element("h3", "", season.crop_name)
        );

        item.appendChild(
            element(
                "strong", "ow-land-area",
                area(season.cultivated_area_acres)
            )
        );

        detail(
            item, "Sowing", formatDate(season.sowing_date)
        );

        detail(
            item, "Expected Harvest",
            formatDate(season.expected_harvest_date)
        );

        if (season.actual_harvest_date) {

            detail(
                item, "Actual Harvest",
                formatDate(season.actual_harvest_date)
            );
        }

        if (season.notes) {
            detail(item, "Notes", season.notes);
        }

        const controls = [];

        if (season.status === "planned") {

            controls.push(
                button(
                    "Start Growing",
                    () => changeSeason(season, "growing"),
                    "sprout"
                )
            );
        }

        if (season.status === "growing") {

            controls.push(
                button(
                    "Record Harvest",
                    () => changeSeason(season, "harvested"),
                    "wheat"
                )
            );
        }

        if (["planned", "growing"].includes(season.status)) {

            controls.push(
                button(
                    "Cancel Season",
                    () => changeSeason(season, "cancelled")
                )
            );
        }

        if (["planned", "cancelled"].includes(season.status)) {

            controls.push(
                button(
                    "Delete",
                    () => remove(
                        "seasons",
                        season.season_id,
                        season.season_name
                    ),
                    "trash-2"
                )
            );
        }

        if (controls.length) actions(item, ...controls);

        return item;
    }

    function renderLease(lease) {

        const item = card(
            lease.plot_name,
            lease.farm_name,
            title(lease.lease_status)
        );

        item.appendChild(
            element(
                "strong", "ow-land-area",
                money.format(lease.lease_amount)
            )
        );

        detail(item, "Landlord", lease.landlord_name);
        detail(item, "Phone", lease.landlord_phone);

        detail(
            item, "Start", formatDate(lease.start_date)
        );

        detail(
            item, "Expiration", formatDate(lease.end_date)
        );

        detail(
            item, "Payment Due",
            formatDate(lease.payment_due_date)
        );

        if (lease.lease_status === "active") {

            detail(
                item,
                "Days Remaining",
                lease.days_remaining
            );
        }

        if (lease.notes) {
            detail(item, "Notes", lease.notes);
        }

        actions(
            item,
            button("Delete", () => remove(
                "leases",
                lease.lease_id,
                `${lease.plot_name} lease agreement`
            ), "trash-2")
        );

        return item;
    }

    function renderArchived() {

        const records = [

            ...state.archived.farms.map(f => ({
                ...f, kind: "farms"
            })),

            ...state.archived.plots.map(p => ({
                ...p, kind: "plots"
            }))

        ];

        $("ow-archive-count").textContent =
            ` (${records.length})`;

        showList(
            "ow-archive-list",
            records,
            record => {

                const farm = record.kind === "farms";

                const name = farm
                    ? record.farm_name
                    : record.plot_name;

                const id = farm
                    ? record.farm_id
                    : record.plot_id;

                const item = card(
                    name,
                    farm
                        ? "Archived Farm"
                        : `${record.farm_name} — ${area(record.area_acres)}`,
                    "Archived"
                );

                if (!farm && !record.farm_active) {

                    item.appendChild(
                        element(
                            "p", "",
                            "Restore the parent farm first."
                        )
                    );
                }

                actions(
                    item,
                    button(
                        "Restore",
                        () => restore(record.kind, id),
                        "rotate-ccw",
                        true,
                        farm || Boolean(record.farm_active)
                    ),
                    button(
                        "Delete Permanently",
                        () => remove(record.kind, id, name),
                        "trash-2"
                    )
                );

                return item;

            },
            "No archived records."
        );
    }

    function render() {

        showStatistics();

        showList(
            "ow-farm-list",
            state.farms,
            renderFarm,
            "Register your first farm."
        );

        showList(
            "ow-plot-list",
            state.plots,
            renderPlot,
            "No agricultural plots registered."
        );

        showList(
            "ow-season-list",
            state.seasons,
            renderSeason,
            "No crop seasons registered."
        );

        showList(
            "ow-lease-list",
            state.leases,
            renderLease,
            "No lease agreements registered."
        );

        renderArchived();

        const tools = $("ow-land-tools");

        tools.replaceChildren();

        const refreshButton = button(
            "Refresh", refresh, "refresh-cw"
        );

        refreshButton.dataset.refresh = "true";

        tools.append(

            refreshButton,

            button(
                "Add Farm",
                () => farmForm(),
                "plus",
                true
            ),

            button(
                "Add Plot",
                () => plotForm(),
                "plus",
                true,
                state.farms.length > 0
            ),

            button(
                "Add Season",
                () => seasonForm(),
                "sprout",
                false,
                state.plots.length > 0 &&
                state.crops.length > 0
            ),

            button(
                "Add Lease",
                () => leaseForm(),
                "calendar",
                false,
                state.plots.some(
                    p => p.ownership_type === "leased"
                )
            ),

            button(
                "Custom Crop",
                cropForm,
                "plus"
            )

        );

        icons();

        updateControls();
    }

    $("ow-land-unit").addEventListener("change", event => {

        state.unit = event.target.value;

        if (state.ready) render();
    });

    // Refresh whenever Land Management becomes active.

    let wasActive = false;

    const observer = new MutationObserver(() => {

        const active = page.classList.contains("active");

        if (active && !wasActive) refresh();

        wasActive = active;

    });

    observer.observe(page, {
        attributes: true,
        attributeFilter: ["class"]
    });

    const refreshButton = button(
        "Refresh", refresh, "refresh-cw"
    );

    refreshButton.dataset.refresh = "true";

    $("ow-land-tools").appendChild(refreshButton);

    updateControls();
    icons();

    if (page.classList.contains("active")) {

        wasActive = true;

        refresh();
    }

})();
