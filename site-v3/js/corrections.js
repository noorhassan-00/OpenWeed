
/* OpenWeed Financial Transaction Corrections */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const page = document.getElementById("page-settings");

    if (!api || !page) return;

    let records = [];
    let busy = false;

    const types = [
        ["expense", "Expenses and Purchases"],
        ["sale", "Sales"],
        ["loan", "Loans"],
        ["payment", "Payments"],
        ["stock", "Stock Adjustments"]
    ];

    function el(tag, cls = "", text = "") {
        const node = document.createElement(tag);

        node.className = cls;
        node.textContent = text;

        return node;
    }

    function button(text, secondary = false) {
        const node = el(
            "button",
            "ow-land-button" +
            (secondary ? " secondary" : ""),
            text
        );

        node.type = "button";

        return node;
    }

    function currency(value) {
        const number = Number(value);

        return "PKR " + number.toLocaleString(
            "en-PK",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            }
        );
    }

    function field(labelText, input) {
        const wrapper = el("div", "ow-land-field");
        const label = el("label", "", labelText);

        label.htmlFor = input.id;

        wrapper.append(label, input);

        return wrapper;
    }

    const wrapper = el("div", "ow-land");

    const panel = el("section", "ow-land-panel");
    panel.id = "ow-corrections-panel";

    const heading = el(
        "h2", "", "Transaction Corrections"
    );

    const description = el(
        "p", "",
        "Correct transactions recorded by mistake. " +
        "Original records and correction reasons are preserved."
    );

    const notice = el(
        "p", "",
        "Use this only for incorrect entries. " +
        "Actual refunds, stock returns and loan repayments " +
        "are separate financial events."
    );

    notice.style.cssText = `
        padding:12px;
        border:1px solid #b59449;
        border-radius:8px;
        margin:12px 0;
    `;

    const form = el("form", "ow-land-form");

    const kind = el("select");
    kind.id = "ow-correction-kind";

    types.forEach(([value, label]) => {
        kind.appendChild(
            new Option(label, value)
        );
    });

    const recordSelect = el("select");
    recordSelect.id = "ow-correction-record";
    recordSelect.required = true;

    const details = el("div");

    details.style.cssText = `
        padding:12px;
        border:1px solid currentColor;
        border-radius:8px;
        opacity:.85;
        white-space:pre-wrap;
        overflow-wrap:anywhere;
    `;

    const reason = el("textarea");
    reason.id = "ow-correction-reason";
    reason.placeholder =
        "Explain why the original entry was incorrect.";

    reason.required = true;
    reason.minLength = 5;
    reason.maxLength = 500;
    reason.rows = 3;

    const confirmation = el("input");
    confirmation.type = "checkbox";
    confirmation.id = "ow-correction-confirmation";
    confirmation.required = true;

    const confirmationLabel = el("label");

    confirmationLabel.htmlFor =
        confirmation.id;

    confirmationLabel.style.cssText = `
        display:flex;
        align-items:flex-start;
        gap:10px;
        margin:12px 0;
        cursor:pointer;
    `;

    confirmationLabel.append(
        confirmation,
        document.createTextNode(
            "I confirm this is an incorrect record " +
            "and not a real financial refund or return."
        )
    );

    const actions = el("div");

    actions.style.cssText = `
        display:flex;
        flex-wrap:wrap;
        gap:10px;
        margin-top:12px;
    `;

    const submit = button("Void Transaction");

    submit.type = "submit";

    const refresh = button("Refresh Records", true);

    const reload = button("Reload Workspace", true);

    reload.onclick = () => location.reload();

    actions.append(submit, refresh, reload);

    const status = el(
        "div", "ow-land-message"
    );

    status.setAttribute("role", "status");

    const historyHeading = el(
        "h3", "", "Transaction History"
    );

    const historyDescription = el(
        "p", "",
        "Showing up to 200 recent records " +
        "for the selected transaction type."
    );

    const tableContainer = el("div");

    tableContainer.style.cssText =
        "overflow-x:auto;width:100%";

    function message(text, error = false) {
        status.textContent = text;

        status.className =
            "ow-land-message " +
            (error ? "error" : "success");
    }

    function canCorrect(record) {
        if (kind.value === "expense") {
            return record.status === "active";
        }

        if (kind.value === "stock") {
            return record.status === "recorded";
        }

        return record.status === "posted";
    }

    function selectedRecord() {
        return records.find(
            record =>
                String(record.record_id) ===
                recordSelect.value
        );
    }

    function updateControls() {
        kind.disabled = busy;
        recordSelect.disabled = busy;
        reason.disabled = busy;
        confirmation.disabled = busy;
        refresh.disabled = busy;
        reload.disabled = busy;

        const record = selectedRecord();

        submit.disabled =
            busy ||
            !record ||
            !canCorrect(record);
    }

    function renderDetails() {
        const record = selectedRecord();

        if (!record) {
            details.textContent =
                "Select a transaction to review its details.";

            updateControls();
            return;
        }

        const lines = [
            `Record #${record.record_id}`,
            `Farm: ${record.farm_name}`,
            `Transaction: ${record.label}`,
            `Date: ${record.record_date}`,
            `Amount: ${currency(record.amount)}`,
            `Status: ${record.status}`
        ];

        if (record.quantity !== undefined) {
            lines.push(
                `Quantity: ${record.quantity} ${record.base_unit}`
            );
        }

        if (record.notes) {
            lines.push(`Notes: ${record.notes}`);
        }

        details.textContent = lines.join("\n");

        updateControls();
    }

    function renderHistory() {
        tableContainer.replaceChildren();

        if (!records.length) {
            tableContainer.appendChild(
                el("p", "", "No transactions found.")
            );
            return;
        }

        const table = el("table");

        table.style.cssText = `
            width:100%;
            border-collapse:collapse;
            font-size:inherit;
        `;

        const header = el("thead");
        const headerRow = el("tr");

        [
            "ID", "Farm", "Transaction",
            "Date", "Amount", "Status", "Notes"
        ].forEach(label => {
            const cell = el("th", "", label);

            cell.style.cssText = `
                padding:12px;
                text-align:left;
                border-bottom:1px solid #8885;
                white-space:nowrap;
            `;

            headerRow.appendChild(cell);
        });

        header.appendChild(headerRow);

        const body = el("tbody");

        records.forEach(record => {
            const row = el("tr");

            const values = [
                `#${record.record_id}`,
                record.farm_name,
                record.label,
                record.record_date,
                currency(record.amount),
                record.status,
                record.notes || "—"
            ];

            values.forEach((value, index) => {
                const cell = el(
                    "td", "", String(value ?? "")
                );

                cell.style.cssText = `
                    padding:12px;
                    vertical-align:top;
                    border-bottom:1px solid #8883;
                    overflow-wrap:anywhere;
                `;

                if (index === 6) {
                    cell.style.minWidth = "180px";
                    cell.style.whiteSpace = "pre-wrap";
                }

                row.appendChild(cell);
            });

            body.appendChild(row);
        });

        table.append(header, body);

        tableContainer.appendChild(table);
    }

    function renderRecords() {
        recordSelect.replaceChildren(
            new Option("Select transaction", "")
        );

        records
            .filter(canCorrect)
            .forEach(record => {
                const label =
                    `#${record.record_id} — ` +
                    `${record.farm_name} — ` +
                    `${record.label} — ` +
                    currency(record.amount);

                recordSelect.appendChild(
                    new Option(
                        label,
                        String(record.record_id)
                    )
                );
            });

        submit.textContent =
            kind.value === "stock"
                ? "Reverse Stock Movement"
                : "Void Transaction";

        renderDetails();
        renderHistory();
    }

    async function loadRecords(successMessage = "") {
        records = [];

        renderRecords();

        try {
            const data = await api.request(
                `/corrections/${kind.value}`
            );

            records = data.records || [];

            renderRecords();

            message(
                successMessage ||
                `${records.length} transactions loaded.`
            );

        } catch (error) {
            message(
                typeof error.detail === "string"
                    ? error.detail
                    : "Unable to load transactions.",
                true
            );
        }
    }

    async function refreshRecords() {
        if (busy) return;

        busy = true;
        updateControls();

        try {
            await loadRecords();

        } finally {
            busy = false;
            updateControls();
        }
    }

    kind.onchange = () => {
        reason.value = "";
        confirmation.checked = false;

        refreshRecords();
    };

    recordSelect.onchange = () => {
        reason.value = "";
        confirmation.checked = false;

        renderDetails();
    };

    refresh.onclick = refreshRecords;

    form.onsubmit = async event => {
        event.preventDefault();

        if (busy) return;

        const record = selectedRecord();

        if (!record || !canCorrect(record)) {
            message(
                "Select an eligible transaction.",
                true
            );
            return;
        }

        const correctionReason = reason.value.trim();

        if (correctionReason.length < 5) {
            message(
                "Provide a valid correction reason.",
                true
            );
            return;
        }

        if (!confirmation.checked) {
            message(
                "Confirm the correction before continuing.",
                true
            );
            return;
        }

        const accepted = window.confirm(
            `Correct transaction #${record.record_id}?\n\n` +
            "The original record will remain in the history."
        );

        if (!accepted) return;

        busy = true;
        updateControls();

        try {
            const result = await api.request(
                `/corrections/${kind.value}/${record.record_id}`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        reason: correctionReason
                    })
                }
            );

            reason.value = "";
            confirmation.checked = false;

            await loadRecords(
                result.message +
                " Reload the workspace to refresh all financial pages."
            );

        } catch (error) {
            message(
                typeof error.detail === "string"
                    ? error.detail
                    : "Correction failed. Refresh records before retrying.",
                true
            );

        } finally {
            busy = false;
            updateControls();
        }
    };

    form.append(
        field("Transaction Type", kind),
        field("Select Transaction", recordSelect),
        details,
        field("Correction Reason", reason),
        confirmationLabel,
        actions
    );

    panel.append(
        heading,
        description,
        notice,
        form,
        status,
        historyHeading,
        historyDescription,
        tableContainer
    );

    wrapper.appendChild(panel);
    page.appendChild(wrapper);

    let wasActive = page.classList.contains("active");

    new MutationObserver(() => {
        const active = page.classList.contains("active");

        if (active && !wasActive && !busy) {
            refreshRecords();
        }

        wasActive = active;

    }).observe(page, {
        attributes: true,
        attributeFilter: ["class"]
    });

    refreshRecords();

})();
