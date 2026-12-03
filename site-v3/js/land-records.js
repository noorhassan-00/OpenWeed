
/* OpenWeed Detection History and Weed Treatment */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const BASE = "http://127.0.0.1:8000";

    const local = ["localhost", "127.0.0.1"].includes(
        window.location.hostname
    );

    const historyPage = document.getElementById(
        "page-detection-history"
    );

    const treatmentPage = document.getElementById(
        "page-weed-treatment"
    );

    if (!historyPage || !treatmentPage) return;

    const $ = id => document.getElementById(id);

    function el(tag, className = "", text = "") {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    function button(label, handler, primary = false) {
        const b = el(
            "button",
            "ow-land-button" + (primary ? "" : " secondary"),
            label
        );

        b.type = "button";
        b.addEventListener("click", handler);
        return b;
    }

    const displayDate = value =>
        value ? String(value).replace("T", " ").slice(0, 19) : "—";

    const pretty = value =>
        String(value || "Not specified").replaceAll("_", " ");

    const currency = value =>
        new Intl.NumberFormat("en-PK", {
            style: "currency",
            currency: "PKR",
            currencyDisplay: "code"
        }).format(Number(value || 0));

    function notify(id, text, error = false) {
        $(id).textContent = text;
        $(id).className =
            "ow-land-message " + (error ? "error" : "success");
    }

    function errorText(error) {
        if (error.status === 409)
            return "Operation conflicts with existing records.";
        if (error.status === 422)
            return "Check all values and selected records.";
        if (error.status === 404)
            return "Record not found.";
        return "Operation could not be confirmed. Refresh before retrying.";
    }

    function post(endpoint, payload) {
        return api.request(endpoint, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload)
        });
    }

    historyPage.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Detection History</h1>
                    <p>Review saved AI predictions and agricultural scan records.</p>
                </div>
                <button id="ow-history-refresh" type="button"
                    class="ow-land-button secondary">Refresh</button>
            </div>

            <div id="ow-history-message"
                class="ow-land-message" role="status">
                Loading detection history...
            </div>

            <section class="ow-land-panel">
                <h2>Search Records</h2>

                <form id="ow-history-filter" class="ow-land-form">
                    <div class="ow-land-field">
                        <label for="ow-history-source">Source</label>
                        <select id="ow-history-source" name="source">
                            <option value="">All sources</option>
                            <option value="image">Image</option>
                            <option value="live">Live</option>
                            <option value="video">Video</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-history-plot">Plot</label>
                        <select id="ow-history-plot" name="plot_id">
                            <option value="">All plots</option>
                        </select>
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-history-start">From Date</label>
                        <input id="ow-history-start"
                            name="start_date" type="date">
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-history-end">To Date</label>
                        <input id="ow-history-end"
                            name="end_date" type="date">
                    </div>

                    <div class="ow-land-field">
                        <label for="ow-history-species">Species</label>
                        <input id="ow-history-species"
                            name="species"
                            placeholder="Search common or scientific name">
                    </div>

                    <div class="ow-land-actions">
                        <button type="submit"
                            class="ow-land-button">Search</button>
                    </div>
                </form>
            </section>

            <section class="ow-land-panel"
                id="ow-scan-detail" hidden></section>

            <section class="ow-land-panel">
                <h2>Saved Scans</h2>
                <div id="ow-history-list" class="ow-land-grid"></div>
                <div id="ow-history-pagination" class="ow-land-actions"></div>
            </section>
        </div>
    `;

    treatmentPage.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Weed Treatment</h1>
                    <p>Track real treatment activities and verified outcomes.</p>
                </div>
                <button id="ow-treatment-refresh" type="button"
                    class="ow-land-button secondary">Refresh</button>
            </div>

            <div id="ow-treatment-message"
                class="ow-land-message" role="status">
                Select weeds from Detection History to register a treatment.
            </div>

            <div id="ow-treatment-stats" class="ow-land-stats"></div>

            <section class="ow-land-panel">
                <h2>Treatment Records</h2>
                <div id="ow-treatment-list" class="ow-land-grid"></div>
            </section>
        </div>
    `;

    let plots = [];
    let seasons = [];
    let offset = 0;
    let historyBusy = false;
    let treatmentBusy = false;
    let detailGeneration = 0;

    function selectOptions(select, records, key, label, first) {
        const previous = select.value;

        select.replaceChildren(new Option(first, ""));

        records.forEach(record => {
            select.appendChild(
                new Option(label(record), String(record[key]))
            );
        });

        if (Array.from(select.options).some(
            option => option.value === previous
        )) select.value = previous;
    }

    async function loadHistory(reset = true) {
        if (historyBusy) return;
        historyBusy = true;

        if (reset) offset = 0;

        $("ow-history-refresh").disabled = true;

        try {
            if (!local || !api)
                throw new Error("Local backend required");

            const [plotData, seasonData] = await Promise.all([
                api.request("/plots"),
                api.request("/seasons")
            ]);

            plots = plotData.plots;
            seasons = seasonData.seasons;

            selectOptions(
                $("ow-history-plot"),
                plots, "plot_id",
                p => `${p.farm_name} — ${p.plot_name}`,
                "All plots"
            );

            const params = new URLSearchParams();

            for (const [key, value] of new FormData(
                $("ow-history-filter")
            )) {
                if (value) params.set(key, value);
            }

            params.set("offset", String(offset));

            const data = await api.request(`/scans?${params}`);

            const list = $("ow-history-list");
            list.replaceChildren();

            data.scans.forEach(scan => {
                const card = el("article", "ow-land-card");

                const img = document.createElement("img");
                img.src =
                    `${BASE}/api/scans/${scan.scan_id}/image/processed`;
                img.alt = "Saved detection result";
                img.loading = "lazy";
                img.style.cssText =
                    "width:100%;height:150px;object-fit:contain;border-radius:8px";

                card.append(
                    img,
                    el("h3", "", `Scan #${scan.scan_id}`),
                    el("p", "", displayDate(scan.scanned_at)),
                    el("p", "",
                        `${pretty(scan.source)} · ${pretty(scan.detection_mode)} mode`),
                    el("p", "", scan.plot_name || "No associated plot"),
                    el("strong", "ow-land-area",
                        `${scan.weeds} weed detections`),
                    el("p", "", `${scan.total} total detections`),
                    el("p", "", scan.confidence === null
                        ? "No confidence available"
                        : `Average confidence: ${Number(scan.confidence).toFixed(1)}%`),
                    button(
                        "View Details",
                        () => openScan(scan.scan_id), true
                    )
                );

                list.appendChild(card);
            });

            if (!data.scans.length)
                list.appendChild(
                    el("div", "ow-land-empty", "No scans found.")
                );

            const paging = $("ow-history-pagination");
            paging.replaceChildren();

            if (offset > 0)
                paging.appendChild(button("Previous", () => {
                    offset = Math.max(0, offset - 50);
                    loadHistory(false);
                }));

            if (data.has_more)
                paging.appendChild(button("Next", () => {
                    offset += 50;
                    loadHistory(false);
                }));

            notify(
                "ow-history-message",
                `${data.scans.length} saved scans on this page.`
            );

        } catch (error) {
            $("ow-history-list").replaceChildren();

            notify(
                "ow-history-message",
                "Detection history is unavailable. Check the local backend.",
                true
            );

        } finally {
            historyBusy = false;
            $("ow-history-refresh").disabled = false;
        }
    }

    function field(form, name, label, type = "text", options = {}) {
        const wrapper = el("div", "ow-land-field");
        const input = document.createElement(
            type === "select" ? "select" :
            type === "textarea" ? "textarea" : "input"
        );

        input.name = name;

        if (input.tagName === "INPUT")
            input.type = type;

        if (type === "select") {
            options.choices.forEach(([value, text]) => {
                input.appendChild(new Option(text, value));
            });
        }

        input.required = Boolean(options.required);

        if (options.min !== undefined) input.min = options.min;
        if (options.max !== undefined) input.max = options.max;
        if (options.step !== undefined) input.step = options.step;
        if (options.maxLength) input.maxLength = options.maxLength;

        if (options.value !== undefined)
            input.value = options.value;

        const labelNode = el("label", "", label);
        labelNode.appendChild(input);

        wrapper.appendChild(labelNode);
        form.appendChild(wrapper);

        return input;
    }

    function payload(form) {
        const data = {};

        for (const [key, value] of new FormData(form))
            data[key] = String(value).trim() || null;

        return data;
    }

    function submitButton(form, label, handler) {
        const b = el("button", "ow-land-button", label);

        b.type = "submit";
        form.appendChild(b);

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (b.disabled) return;

            b.disabled = true;

            try {
                await handler();
            } finally {
                b.disabled = false;
            }
        });
    }

    async function openScan(scanId) {
        const generation = ++detailGeneration;

        try {
            const data = await api.request(`/scans/${scanId}`);

            if (generation !== detailGeneration) return;

            const scan = data.scan;
            const panel = $("ow-scan-detail");

            panel.replaceChildren();

            const heading = el("div", "ow-land-section-heading");

            heading.append(
                el("h2", "", `Scan #${scanId}`),
                button("Close", () => {
                    detailGeneration++;
                    panel.hidden = true;
                })
            );

            panel.appendChild(heading);

            panel.appendChild(el(
                "p", "",
                `${displayDate(scan.scanned_at)} · ${pretty(scan.source)}`
            ));

            if (scan.simulation_enabled)
                panel.appendChild(el(
                    "p", "ow-land-message",
                    "Simulation result only. No physical treatment was performed."
                ));

            const images = el("div", "ow-land-grid");

            for (const variant of ["original", "processed"]) {
                const card = el("div", "ow-land-card");

                const img = document.createElement("img");

                img.src = `${BASE}/api/scans/${scanId}/image/${variant}`;
                img.alt = `${variant} scan image`;
                img.style.cssText =
                    "width:100%;max-height:320px;object-fit:contain";

                card.append(
                    el("h3", "", pretty(variant)),
                    img
                );

                images.appendChild(card);
            }

            panel.appendChild(images);

            // Associate a scan with agricultural land.
            const association = el("form", "ow-land-form");

            const plotSelect = field(
                association, "plot_id", "Agricultural Plot", "select",
                {
                    choices: [
                        ["", "Unassigned"],
                        ...plots.map(p => [
                            p.plot_id,
                            `${p.farm_name} — ${p.plot_name}`
                        ])
                    ],
                    value: scan.plot_id || ""
                }
            );

            const seasonSelect = field(
                association, "season_id", "Crop Season", "select",
                {choices: [["", "No crop season"]]}
            );

            function updateSeasons() {
                selectOptions(
                    seasonSelect,
                    seasons.filter(s =>
                        String(s.plot_id) === plotSelect.value &&
                        s.status !== "cancelled"
                    ),
                    "season_id",
                    s => `${s.crop_name} — ${s.season_name}`,
                    "No crop season"
                );
            }

            plotSelect.addEventListener("change", updateSeasons);

            updateSeasons();

            seasonSelect.value = String(scan.season_id || "");

            submitButton(
                association, "Save Association", async () => {
                    try {
                        await post(`/scans/${scanId}/associate`, {
                            plot_id: Number(plotSelect.value) || null,
                            season_id: Number(seasonSelect.value) || null
                        });

                        notify("ow-history-message", "Association saved.");
                        await loadHistory(false);
                        await openScan(scanId);

                    } catch (error) {
                        notify(
                            "ow-history-message",
                            errorText(error), true
                        );
                    }
                }
            );

            panel.appendChild(association);

            panel.appendChild(el("h2", "", "Individual Detections"));

            const selection = el("div", "ow-land-grid");
            const selected = new Set();

            data.detections.forEach(detection => {
                const card = el("article", "ow-land-card");

                card.append(
                    el("h3", "",
                        `${detection.detection_number}. ${pretty(detection.plant_class)}`),
                    el("p", "", detection.common_name || "Species not identified"),
                    el("p", "", detection.scientific_name || ""),
                    el("p", "",
                        `Confidence: ${Number(detection.detection_confidence).toFixed(2)}%`),
                    el("p", "",
                        `Growth stage: ${detection.growth_stage || "Unknown"}`),
                    el("p", "",
                        `Identification: ${pretty(detection.identification_status)}`),
                    el("p", "",
                        `Box: ${[
                            detection.box_x1, detection.box_y1,
                            detection.box_x2, detection.box_y2
                        ].join(", ")}`),
                    el("p", "",
                        `Treatment: ${detection.recorded_outcomes || "Not recorded"}`)
                );

                if (detection.plant_class === "weed") {
                    const label = el("label", "", " Select for treatment");
                    const checkbox = document.createElement("input");
                    checkbox.type = "checkbox";

                    checkbox.addEventListener("change", () => {
                        if (checkbox.checked)
                            selected.add(detection.detection_id);
                        else
                            selected.delete(detection.detection_id);
                    });

                    label.prepend(checkbox);
                    card.appendChild(label);
                }

                selection.appendChild(card);
            });

            panel.appendChild(selection);

            if (!data.detections.length)
                panel.appendChild(
                    el("p", "", "No detections in this scan.")
                );

            const treatmentForm = el("div");

            panel.appendChild(button(
                "Register Treatment for Selected Weeds",
                () => {
                    if (!selected.size) {
                        window.alert("Select at least one weed.");
                        return;
                    }

                    showTreatmentForm(
                        treatmentForm,
                        scanId,
                        Array.from(selected)
                    );
                },
                true
            ));

            panel.appendChild(treatmentForm);

            panel.hidden = false;
            panel.scrollIntoView({block: "nearest"});

        } catch (error) {
            notify("ow-history-message", errorText(error), true);
        }
    }

    function showTreatmentForm(container, scanId, ids) {
        container.replaceChildren();

        container.appendChild(el(
            "h3", "", `Register treatment for ${ids.length} selected weeds`
        ));

        const form = el("form", "ow-land-form");

        const token = crypto.randomUUID();

        field(form, "treatment_method", "Treatment Method", "select", {
            required: true,
            choices: [
                ["manual_removal", "Manual Removal"],
                ["mechanical", "Mechanical"],
                ["herbicide", "Herbicide"],
                ["other", "Other"]
            ]
        });

        field(form, "treatment_date", "Planned Treatment Date", "date");

        field(form, "herbicide_name", "Herbicide Name", "text", {
            maxLength: 150
        });

        field(form, "chemical_quantity", "Chemical Quantity", "number", {
            min: 0, step: "0.001", value: "0", required: true
        });

        field(form, "chemical_unit", "Chemical Unit", "select", {
            choices: [
                ["", "Not applicable"],
                ["ml", "Millilitre"],
                ["litre", "Litre"],
                ["gram", "Gram"],
                ["kg", "Kilogram"]
            ]
        });

        for (const [name, label] of [
            ["chemical_cost", "Chemical Cost (PKR)"],
            ["labour_cost", "Labour Cost (PKR)"],
            ["equipment_cost", "Equipment Cost (PKR)"],
            ["other_cost", "Other Cost (PKR)"]
        ]) {
            field(form, name, label, "number", {
                min: 0, step: "0.01",
                value: "0", required: true
            });
        }

        field(form, "notes", "Treatment Notes", "textarea", {
            maxLength: 5000
        });

        submitButton(form, "Save Treatment", async () => {
            try {
                await post("/treatments", {
                    ...payload(form),
                    treatment_uuid: token,
                    scan_id: scanId,
                    detection_ids: ids
                });

                notify(
                    "ow-history-message",
                    "Treatment registered. Open Weed Treatment to record its outcome."
                );

                await openScan(scanId);

            } catch (error) {
                notify(
                    "ow-history-message",
                    errorText(error), true
                );
            }
        });

        container.appendChild(form);

        container.appendChild(button(
            "Cancel", () => container.replaceChildren()
        ));
    }

    async function loadTreatments() {
        if (treatmentBusy) return;
        treatmentBusy = true;

        $("ow-treatment-refresh").disabled = true;

        try {
            const data = await api.request("/treatments");
            const records = data.treatments;

            const stats = $("ow-treatment-stats");
            stats.replaceChildren();

            for (const [name, value] of [
                ["Total Treatments", records.length],
                ["Pending", records.filter(
                    t => t.status === "pending"
                ).length],
                ["In Progress", records.filter(
                    t => t.status === "in_progress"
                ).length],
                ["Completed", records.filter(
                    t => t.status === "completed"
                ).length]
            ]) {
                const card = el("div", "ow-land-stat");

                card.append(
                    el("span", "", name),
                    el("strong", "", String(value))
                );

                stats.appendChild(card);
            }

            const list = $("ow-treatment-list");
            list.replaceChildren();

            records.forEach(record => {
                const card = el("article", "ow-land-card");

                card.append(
                    el("h3", "", `Treatment #${record.treatment_id}`),
                    el("span", "ow-land-tag", pretty(record.status)),
                    el("p", "", pretty(record.treatment_method)),
                    el("p", "", record.plot_name || "No associated plot"),
                    el("p", "", `${record.weed_count} weed detections`),
                    el("p", "", `Date: ${record.treatment_date || "Not specified"}`),
                    el("p", "", `Outcome: ${record.outcomes || "Pending"}`),
                    el("strong", "ow-land-area",
                        currency(record.total_cost)),
                    el("p", "", "Recorded treatment cost"),
                    el("p", "", record.notes || "")
                );

                const statusControls = el("div", "ow-land-field");

                if (record.status === "pending")
                    statusControls.appendChild(button(
                        "Start Treatment",
                        () => changeTreatment(record, {
                            status: "in_progress"
                        })
                    ));

                if (["pending", "in_progress"].includes(record.status)) {
                    statusControls.append(
                        button("Record Outcome", () => {
                            showOutcomeForm(
                                statusControls, record
                            );
                        }, true),
                        button("Cancel Treatment", () => {
                            if (window.confirm("Cancel this treatment?"))
                                changeTreatment(record, {
                                    status: "cancelled"
                                });
                        })
                    );
                }

                card.appendChild(statusControls);

                list.appendChild(card);
            });

            if (!records.length)
                list.appendChild(
                    el("div", "ow-land-empty", "No treatment records.")
                );

            notify(
                "ow-treatment-message",
                `${records.length} treatment records loaded.`
            );

        } catch (error) {
            notify(
                "ow-treatment-message",
                "Treatment records unavailable.", true
            );

        } finally {
            treatmentBusy = false;
            $("ow-treatment-refresh").disabled = false;
        }
    }

    async function changeTreatment(record, data) {
        if (treatmentBusy) return;
        treatmentBusy = true;

        let succeeded = false;

        try {
            await post(
                `/treatments/${record.treatment_id}/status`,
                data
            );

            succeeded = true;

        } catch (error) {
            notify(
                "ow-treatment-message",
                errorText(error), true
            );

        } finally {
            treatmentBusy = false;
        }

        if (succeeded) await loadTreatments();
    }

    function showOutcomeForm(container, record) {
        container.replaceChildren();

        const form = el("form", "ow-land-field");

        field(form, "treatment_date", "Actual Treatment Date", "date", {
            required: true
        });

        field(form, "outcome", "Verified Outcome", "select", {
            required: true,
            choices: [
                ["", "Select verified outcome"],
                ["treated", "Treated"],
                ["removed", "Removed"],
                ["regrowth", "Regrowth"],
                ["unsuccessful", "Unsuccessful"]
            ]
        });

        submitButton(form, "Confirm Outcome", async () => {
            if (!window.confirm(
                "Confirm this outcome was verified in the field for every selected weed?"
            )) return;

            await changeTreatment(record, {
                ...payload(form),
                status: "completed"
            });
        });

        container.appendChild(form);
        container.appendChild(button("Cancel", loadTreatments));
    }

    $("ow-history-refresh").addEventListener(
        "click", () => loadHistory()
    );

    $("ow-history-filter").addEventListener("submit", event => {
        event.preventDefault();
        loadHistory();
    });

    $("ow-treatment-refresh").addEventListener(
        "click", loadTreatments
    );

    function observePage(page, callback) {
        let active = false;

        const observer = new MutationObserver(() => {
            const next = page.classList.contains("active");

            if (next && !active) callback();

            active = next;
        });

        observer.observe(page, {
            attributes: true,
            attributeFilter: ["class"]
        });
    }

    observePage(historyPage, loadHistory);
    observePage(treatmentPage, loadTreatments);

    // Automatic history logging.
    // Existing AI functions remain unchanged on disk.

    const captureData = new WeakMap();
    const sampleRuns = new Map();

    let pending = 0;
    let saveQueue = Promise.resolve();

    function loggingStatus(source, text, error = false) {
        const target = $(`${source}-message`);

        if (!target) return;

        let status = $(`ow-save-${source}`);

        if (!status) {
            status = el("div", "ow-land-message");
            status.id = `ow-save-${source}`;
            status.setAttribute("role", "status");
            target.after(status);
        }

        status.textContent = text;

        status.className =
            "ow-land-message " + (error ? "error" : "success");
    }

    async function jpeg(blob, width, height) {
        const bitmap = await createImageBitmap(blob);

        try {
            const canvas = document.createElement("canvas");

            canvas.width = width;
            canvas.height = height;

            const ctx = canvas.getContext("2d");

            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(bitmap, 0, 0, width, height);

            return canvas.toDataURL("image/jpeg", 0.88);

        } finally {
            bitmap.close();
        }
    }

    function allowSample(source, key) {
        if (source === "image") return true;

        const now = performance.now();
        let run = sampleRuns.get(source);

        if (!run || run.key !== key) {
            run = {key, count: 0, last: -Infinity};
            sampleRuns.set(source, run);
        }

        // Store at most 12 snapshots per live/video run,
        // separated by at least five seconds of processing time.

        if (run.count >= 12 || now - run.last < 5000)
            return false;

        run.count++;
        run.last = now;

        return true;
    }

    async function storeResult(data, meta, source) {
        const width = Number(data.image_width);
        const height = Number(data.image_height);

        if (!width || !height)
            throw new Error("Missing image dimensions");

        const processedBlob =
            await (await fetch(data.image)).blob();

        const detections = data.detections.map(d => ({
            plant_class: d.class,
            common_name: d.species || null,
            scientific_name: d.scientific_name || null,
            confidence: Number(d.confidence),
            growth_stage: d.growth_stage || null,
            growth_confidence: d.growth_confidence ?? null,
            status: d.status,
            box: [
                Math.max(0, Math.min(width, Math.round(d.box[0]))),
                Math.max(0, Math.min(height, Math.round(d.box[1]))),
                Math.max(0, Math.min(width, Math.round(d.box[2]))),
                Math.max(0, Math.min(height, Math.round(d.box[3])))
            ]
        })).filter(d =>
            d.box[2] > d.box[0] && d.box[3] > d.box[1]
        );

        return post("/scans", {
            scan_uuid: crypto.randomUUID(),
            source,
            mode: meta.precision ? "precision" : "fast",
            width,
            height,
            threshold: meta.threshold,
            processing_ms: Number(data.processing_ms),
            simulation: Boolean(data.simulation),
            spray_recommended: Boolean(data.spray_recommended),
            original: await jpeg(meta.blob, width, height),
            processed: await jpeg(processedBlob, width, height),
            detections
        });
    }

    function installCapture() {
        if (!local || !api) return;

        if (
            typeof window.detect !== "function" ||
            typeof window.recordResult !== "function"
        ) {
            console.warn("OpenWeed history capture unavailable.");
            return;
        }

        const originalDetect = window.detect;
        const originalRecord = window.recordResult;

        window.detect = async function(
            blob, simulation = false, precision = false
        ) {
            const threshold = Number($("confidence").value);

            const result = await originalDetect.apply(
                this, arguments
            );

            captureData.set(result, {
                blob, threshold, precision
            });

            return result;
        };

        window.recordResult = function(data, source, key) {
            const result = originalRecord.apply(
                this, arguments
            );

            // History failures must never interrupt inference.
            try {
                const meta = captureData.get(data);

                if (!meta) return result;

                if (pending >= 3) {
                    if (source === "image")
                        loggingStatus(
                            source,
                            "Scan not saved: storage queue is busy.",
                            true
                        );

                    return result;
                }

                if (!allowSample(source, key)) return result;

                pending++;

                loggingStatus(source, "Saving detection history...");

                saveQueue = saveQueue.then(async () => {
                    try {
                        const saved = await storeResult(
                            data, meta, source
                        );

                        loggingStatus(
                            source,
                            `Saved to Detection History — Scan #${saved.scan_id}`
                        );

                    } catch (error) {
                        loggingStatus(
                            source,
                            "History save could not be confirmed. AI detection is unaffected.",
                            true
                        );

                        console.warn(
                            "OpenWeed history save failed.",
                            error.message
                        );

                    } finally {
                        pending--;
                    }
                });

            } catch (error) {
                console.warn("History capture skipped.");
            }

            return result;
        };
    }

    // app.js loads after this module.
    // Install the hooks once all scripts have been loaded.

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded", installCapture, {once: true}
        );
    } else {
        installCapture();
    }

})();
