
/* OpenWeed Weather and Task Planning */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const $ = id => document.getElementById(id);

    const weatherPage = $("page-weather-alerts");
    const tasksPage = $("page-task-reminders");

    if (!weatherPage || !tasksPage) return;

    const state = {
        farms: [],
        plots: [],
        seasons: [],
        tasks: [],
        financial_reminders: [],
        lease_reminders: [],
        locations: [],
        weather: null,
        selectedLocation: null,
        taskBusy: false,
        weatherBusy: false
    };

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
        node.addEventListener("click", handler);
        return node;
    }

    function message(id, text, error = false) {
        const node = $(id);
        node.textContent = text;
        node.className = "ow-land-message " +
            (error ? "error" : "success");
    }

    function errorText(error) {
        return typeof error.detail === "string"
            ? error.detail
            : "Operation unavailable. Check the backend and try again.";
    }

    function post(path, body = {}) {
        return api.request(path, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(body)
        });
    }

    const pretty = value =>
        String(value || "Not specified")
            .replaceAll("_", " ")
            .replace(/\b\w/g, c => c.toUpperCase());

    const money = value =>
        "PKR " + Number(value || 0).toLocaleString("en-PK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

    const unit = (value, suffix) =>
        value === null || value === undefined
            ? "Unavailable" : `${value}${suffix}`;

    const today = () => new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Karachi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());

    function card(title, lines) {
        const node = el("article", "ow-land-card");
        node.appendChild(el("h3", "", title));

        lines.filter(Boolean).forEach(line => {
            node.appendChild(el("p", "", line));
        });

        return node;
    }

    function renderList(id, items, renderer, empty) {
        const target = $(id);
        target.replaceChildren();

        items.forEach(item => {
            target.appendChild(renderer(item));
        });

        if (!items.length)
            target.appendChild(el("p", "ow-land-empty", empty));
    }

    function stats(id, values) {
        const target = $(id);
        target.replaceChildren();

        values.forEach(([label, value]) => {
            const node = el("div", "ow-land-stat");

            node.append(
                el("span", "", label),
                el("strong", "", value)
            );

            target.appendChild(node);
        });
    }

    // WEATHER

    weatherPage.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Weather &amp; Alerts</h1>
                    <p>Weather forecasts for agricultural planning.</p>
                </div>
            </div>

            <section class="ow-land-panel">
                <h2>Weather Location</h2>

                <form id="ow-weather-search" class="ow-land-form">
                    <div class="ow-land-field">
                        <label for="ow-weather-city">City or Town</label>
                        <input id="ow-weather-city" required
                            minlength="2" maxlength="100"
                            placeholder="Enter a city in Pakistan">
                    </div>

                    <button type="submit" class="ow-land-button">
                        Find Location
                    </button>
                </form>

                <div class="ow-land-field">
                    <label for="ow-weather-location">Select Location</label>
                    <select id="ow-weather-location">
                        <option value="">Search for a city first</option>
                    </select>
                </div>

                <button id="ow-weather-load"
                    class="ow-land-button" type="button">
                    Get Forecast
                </button>
            </section>

            <div id="ow-weather-message"
                class="ow-land-message" role="status">
                Select a location to retrieve weather information.
            </div>

            <section class="ow-land-panel">
                <h2>Current Conditions</h2>
                <div class="ow-land-stats"
                    id="ow-weather-current"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Agricultural Weather Alerts</h2>
                <div id="ow-weather-alerts" class="ow-land-grid"></div>
                <p>Planning indicators only. Confirm local field
                    conditions and product instructions before spraying.
                    These are not official severe-weather warnings.</p>
            </section>

            <section class="ow-land-panel">
                <h2>Seven-Day Forecast</h2>
                <div id="ow-weather-forecast" class="ow-land-grid"></div>
                <p>Weather data provided by
                    <a href="https://open-meteo.com/"
                       target="_blank" rel="noopener noreferrer">
                        Open-Meteo
                    </a>.
                </p>
            </section>
        </div>
    `;

    function weatherCondition(code) {
        if (code === null || code === undefined) return "Unavailable";
        if (code === 0) return "Clear";
        if (code <= 2) return "Partly Cloudy";
        if (code === 3) return "Overcast";
        if ([45, 48].includes(code)) return "Fog";
        if (code >= 95) return "Thunderstorm";
        if (code >= 85) return "Snow Showers";
        if (code >= 80) return "Rain Showers";
        if (code >= 71) return "Snow";
        if (code >= 61) return "Rain";
        if (code >= 51) return "Drizzle";
        return "Other Conditions";
    }

    function placeName(place) {
        return [place.name, place.district, place.region]
            .filter(Boolean).join(", ");
    }

    $("ow-weather-search").addEventListener("submit", async event => {
        event.preventDefault();

        if (state.weatherBusy) return;
        state.weatherBusy = true;

        const city = $("ow-weather-city").value.trim();
        const select = $("ow-weather-location");

        try {
            const result = await api.request(
                `/weather/locations?city=${encodeURIComponent(city)}`
            );

            state.locations = result.locations;

            select.replaceChildren(new Option("Select location", ""));

            result.locations.forEach((place, index) => {
                select.appendChild(
                    new Option(placeName(place), String(index))
                );
            });

            if (result.locations.length === 1) select.value = "0";

            message(
                "ow-weather-message",
                result.locations.length
                    ? "Select the correct location and get forecast."
                    : "No matching location found. Try a nearby city.",
                !result.locations.length
            );

        } catch (error) {
            message("ow-weather-message", errorText(error), true);

        } finally {
            state.weatherBusy = false;
        }
    });

    function updateDashboardWeather() {
        const dashboard = $("page-farm-dashboard");

        if (!dashboard || !state.weather) return;

        const section = Array.from(
            dashboard.querySelectorAll("section")
        ).find(node =>
            node.querySelector("h2")?.textContent ===
            "Weather and Field Conditions"
        );

        if (!section) return;

        const current = state.weather.current;

        section.replaceChildren(
            el("h2", "", "Weather and Field Conditions"),
            el("h3", "", placeName(state.selectedLocation)),
            el("p", "",
                `${unit(current.temperature_2m, "°C")} | ` +
                weatherCondition(current.weather_code)),
            el("p", "",
                `Humidity: ${unit(current.relative_humidity_2m, "%")}`),
            el("p", "",
                `Wind: ${unit(current.wind_speed_10m, " km/h")}`),
            el("p", "",
                `Weather valid at: ${current.time || "Unavailable"}`),
            el("p", "", "Latest retrieved forecast — Open-Meteo")
        );

        const alerts = state.weather.forecast[0]?.alerts || [];

        alerts.forEach(alert => {
            section.appendChild(
                el("p", "ow-land-message", alert)
            );
        });
    }

    $("ow-weather-load").addEventListener("click", async () => {
        if (state.weatherBusy) return;

        const index = $("ow-weather-location").value;
        const place = state.locations[Number(index)];

        if (index === "" || !place) {
            message("ow-weather-message", "Select a location first.", true);
            return;
        }

        state.weatherBusy = true;

        $("ow-weather-load").disabled = true;

        message("ow-weather-message", "Retrieving forecast...");

        try {
            const params = new URLSearchParams({
                latitude: place.latitude,
                longitude: place.longitude
            });

            const result = await api.request(
                `/weather/forecast?${params}`
            );

            state.weather = result;
            state.selectedLocation = place;

            const c = result.current;

            stats("ow-weather-current", [
                ["Temperature", unit(c.temperature_2m, "°C")],
                ["Humidity", unit(c.relative_humidity_2m, "%")],
                ["Wind Speed", unit(c.wind_speed_10m, " km/h")],
                ["Precipitation", unit(c.precipitation, " mm")],
                ["Conditions", weatherCondition(c.weather_code)]
            ]);

            renderList(
                "ow-weather-forecast",
                result.forecast,
                day => card(day.date, [
                    weatherCondition(day.weather_code),
                    `High: ${unit(day.temperature_2m_max, "°C")}`,
                    `Low: ${unit(day.temperature_2m_min, "°C")}`,
                    `Rain probability: ${unit(day.precipitation_probability_max, "%")}`,
                    `Rain amount: ${unit(day.precipitation_sum, " mm")}`,
                    `Maximum wind: ${unit(day.wind_speed_10m_max, " km/h")}`
                ]),
                "Forecast unavailable."
            );

            const alerts = result.forecast.flatMap(day =>
                day.alerts.map(text => ({date: day.date, text}))
            );

            renderList(
                "ow-weather-alerts",
                alerts,
                alert => card(alert.date, [alert.text]),
                "No configured weather thresholds exceeded."
            );

            message(
                "ow-weather-message",
                `${placeName(place)} | Forecast valid at: ${c.time}`
            );

            updateDashboardWeather();

        } catch (error) {
            message(
                "ow-weather-message",
                errorText(error) +
                    " Previously retrieved data, if displayed, may be outdated.",
                true
            );

        } finally {
            state.weatherBusy = false;
            $("ow-weather-load").disabled = false;
        }
    });

    // TASK REMINDERS

    tasksPage.innerHTML = `
        <div class="ow-land">
            <div class="ow-land-heading">
                <div>
                    <h1>Task Reminders</h1>
                    <p>Manage field activities and agricultural deadlines.</p>
                </div>
            </div>

            <div id="ow-task-tools" class="ow-land-actions"></div>

            <div id="ow-task-stats" class="ow-land-stats"></div>

            <div id="ow-task-message"
                class="ow-land-message" role="status">
                Loading task records...
            </div>

            <section class="ow-land-panel" id="ow-task-form" hidden>
            </section>

            <section class="ow-land-panel">
                <h2>Scheduled Tasks</h2>

                <div class="ow-land-field">
                    <label for="ow-task-filter">Filter Tasks</label>
                    <select id="ow-task-filter">
                        <option value="">All active tasks</option>
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="overdue">Overdue</option>
                        <option value="due_today">Due Today</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                        <option value="archived">Archived</option>
                    </select>
                </div>

                <div id="ow-task-list" class="ow-land-grid"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Financial Deadlines</h2>
                <p>Outstanding balances due within seven days or overdue.</p>
                <div id="ow-task-finance" class="ow-land-grid"></div>
            </section>

            <section class="ow-land-panel">
                <h2>Upcoming Lease Renewals</h2>
                <p>Leases ending within the next 30 days.</p>
                <div id="ow-task-leases" class="ow-land-grid"></div>
            </section>
        </div>
    `;

    const taskTypes = [
        "irrigation", "fertilization", "sowing",
        "crop_protection", "weed_treatment", "harvesting",
        "purchasing", "payment", "collection",
        "loan_repayment", "lease_renewal",
        "equipment_maintenance", "custom"
    ];

    function openTaskForm(record = null) {
        if (state.taskBusy) return;

        const panel = $("ow-task-form");
        panel.replaceChildren();

        panel.appendChild(
            el("h2", "", record ? "Edit Task" : "Add Task")
        );

        const form = el("form", "ow-land-form");
        const token = crypto.randomUUID();

        function field(name, label, type, options = {}) {
            const wrapper = el("div", "ow-land-field");

            const input = document.createElement(
                ["select", "textarea"].includes(type)
                    ? type : "input"
            );

            input.name = name;
            input.id = `ow-task-input-${name}`;

            if (input.tagName === "INPUT") input.type = type;

            input.required = Boolean(options.required);

            if (options.min !== undefined) input.min = options.min;
            if (options.max !== undefined) input.max = options.max;
            if (options.maxLength) input.maxLength = options.maxLength;

            if (type === "select") {
                input.appendChild(new Option("Select option", ""));

                (options.choices || []).forEach(([value, text]) => {
                    input.appendChild(new Option(text, value));
                });
            }

            input.value = record?.[name] ?? options.value ?? "";

            const labelNode = el("label", "", label);
            labelNode.htmlFor = input.id;

            wrapper.append(labelNode, input);
            form.appendChild(wrapper);

            return input;
        }

        const farm = field("farm_id", "Farm", "select", {
            required: true,
            choices: state.farms.map(f => [f.farm_id, f.farm_name])
        });

        const plot = field("plot_id", "Plot", "select");

        const season = field("season_id", "Crop Season", "select");

        function updateLand() {
            const oldPlot = plot.value;
            const oldSeason = season.value;

            plot.replaceChildren(new Option("Farm level", ""));

            state.plots.filter(p =>
                String(p.farm_id) === farm.value
            ).forEach(p => {
                plot.appendChild(new Option(p.plot_name, p.plot_id));
            });

            plot.value = oldPlot;

            if (!plot.value) plot.value = "";

            season.replaceChildren(new Option("No crop season", ""));

            state.seasons.filter(s =>
                String(s.plot_id) === plot.value &&
                s.status !== "cancelled"
            ).forEach(s => {
                season.appendChild(new Option(
                    `${s.crop_name} — ${s.season_name}`,
                    s.season_id
                ));
            });

            season.value = oldSeason;

            if (!season.value) season.value = "";
        }

        farm.addEventListener("change", updateLand);
        plot.addEventListener("change", updateLand);

        updateLand();

        if (record) {
            plot.value = record.plot_id || "";
            updateLand();
            season.value = record.season_id || "";
        }

        field("title", "Task Title", "text", {
            required: true, maxLength: 200
        });

        field("description", "Description", "textarea", {
            maxLength: 5000
        });

        field("task_type", "Task Type", "select", {
            required: true,
            choices: taskTypes.map(t => [t, pretty(t)]),
            value: "custom"
        });

        field("priority", "Priority", "select", {
            required: true,
            value: "medium",
            choices: ["low", "medium", "high", "urgent"]
                .map(p => [p, pretty(p)])
        });

        field("due_date", "Due Date", "date", {
            required: true, value: today()
        });

        field("due_time", "Due Time", "time");

        const reminder = field(
            "reminder_at", "Reminder Time (Pakistan)",
            "datetime-local"
        );

        if (record?.reminder_at)
            reminder.value = String(record.reminder_at)
                .replace(" ", "T").slice(0, 16);

        field("recurrence", "Repeat Task", "select", {
            required: true,
            value: "none",
            choices: ["none", "daily", "weekly", "monthly", "yearly"]
                .map(value => [value, pretty(value)])
        });

        field("recurrence_interval", "Repeat Every N Periods", "number", {
            required: true, value: 1, min: 1, max: 365
        });

        field("recurrence_end_date", "Repeat Until", "date");

        field("notes", "Notes", "textarea", {maxLength: 5000});

        const submit = el("button", "ow-land-button", "Save Task");
        submit.type = "submit";

        form.append(
            submit,
            button("Cancel", () => {
                if (!state.taskBusy) panel.hidden = true;
            })
        );

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (state.taskBusy) return;

            const data = Object.fromEntries(new FormData(form));

            for (const key of Object.keys(data)) {
                data[key] = String(data[key]).trim() || null;

                if (key.endsWith("_id") && data[key])
                    data[key] = Number(data[key]);
            }

            data.recurrence_interval =
                Number(data.recurrence_interval);

            data.token = token;

            state.taskBusy = true;
            submit.disabled = true;

            let saved = false;

            try {
                await post(
                    record
                        ? `/tasks/${record.task_id}/update`
                        : "/tasks",
                    data
                );

                saved = true;
                panel.hidden = true;

                await loadTasks();

                message("ow-task-message", "Task saved.");

            } catch (error) {
                message(
                    "ow-task-message",
                    saved ? "Saved. Refresh to retrieve records."
                          : errorText(error),
                    true
                );

            } finally {
                state.taskBusy = false;
                submit.disabled = false;
            }
        });

        panel.appendChild(form);
        panel.hidden = false;
        panel.scrollIntoView({block: "nearest"});
    }

    async function taskAction(record, action, payload = {}) {
        if (state.taskBusy) return;
        state.taskBusy = true;

        try {
            const result = await post(
                `/tasks/${record.task_id}/${action}`,
                payload
            );

            await loadTasks();

            message(
                "ow-task-message",
                result.next_task_id
                    ? "Task completed. Next recurring task created."
                    : "Task updated."
            );

        } catch (error) {
            message("ow-task-message", errorText(error), true);

        } finally {
            state.taskBusy = false;
        }
    }

    function renderTasks() {
        const active = state.tasks.filter(t =>
            !t.archived_at &&
            ["pending", "in_progress"].includes(t.status)
        );

        stats("ow-task-stats", [
            ["Active Tasks", active.length],
            ["Due Today", active.filter(t =>
                t.deadline_status === "due_today"
            ).length],
            ["Overdue", active.filter(t =>
                t.deadline_status === "overdue"
            ).length],
            ["Completed", state.tasks.filter(t =>
                t.status === "completed"
            ).length]
        ]);

        const filter = $("ow-task-filter").value;

        const tasks = state.tasks.filter(t => {
            if (!filter) return active.includes(t);

            if (filter === "archived") return Boolean(t.archived_at);

            return !t.archived_at &&
                (t.status === filter || t.deadline_status === filter);
        });

        renderList(
            "ow-task-list",
            tasks,
            task => {
                const node = card(task.title, [
                    `${task.farm_name} — ${task.plot_name || "Farm level"}`,
                    pretty(task.task_type),
                    `Priority: ${pretty(task.priority)}`,
                    `Due: ${task.due_date} ${task.due_time || ""}`,
                    `Status: ${pretty(task.deadline_status)}`,
                    `Repeat: ${pretty(task.recurrence)}`,
                    task.description,
                    task.notes
                ]);

                const actions = el("div", "ow-land-actions");

                if (!task.archived_at) {
                    if (["pending", "in_progress"].includes(task.status)) {
                        actions.append(
                            button("Edit", () => openTaskForm(task)),
                            button("Complete", () => taskAction(
                                task, "status", {status: "completed"}
                            ), true),
                            button("Cancel Task", () => {
                                if (confirm("Cancel this task?"))
                                    taskAction(
                                        task, "status",
                                        {status: "cancelled"}
                                    );
                            })
                        );

                        if (task.status === "pending")
                            actions.appendChild(button(
                                "Start", () => taskAction(
                                    task, "status",
                                    {status: "in_progress"}
                                )
                            ));

                    } else {
                        actions.appendChild(
                            button("Archive", () =>
                                taskAction(task, "archive"))
                        );
                    }
                }

                node.appendChild(actions);
                return node;
            },
            "No matching tasks."
        );

        renderList(
            "ow-task-finance",
            state.financial_reminders,
            r => card(
                `${pretty(r.source_type)} #${r.source_id}`,
                [
                    r.farm_name,
                    r.contact_name,
                    pretty(r.balance_type),
                    `Outstanding: ${money(r.outstanding_amount)}`,
                    `Due: ${r.due_date}`,
                    pretty(r.payment_status)
                ]
            ),
            "No upcoming or overdue financial deadlines."
        );

        renderList(
            "ow-task-leases",
            state.lease_reminders,
            r => card(r.plot_name, [
                r.farm_name,
                r.landlord_name,
                `Lease expires: ${r.end_date}`,
                `Lease amount: ${money(r.lease_amount)}`
            ]),
            "No leases expiring within 30 days."
        );
    }

    async function loadTasks() {
        const [tasks, farms, plots, seasons] = await Promise.all([
            api.request("/tasks"),
            api.request("/farms"),
            api.request("/plots"),
            api.request("/seasons")
        ]);

        Object.assign(state, tasks, {
            farms: farms.farms,
            plots: plots.plots,
            seasons: seasons.seasons
        });

        renderTasks();
    }

    async function refreshTasks() {
        if (state.taskBusy) return;
        state.taskBusy = true;

        try {
            await loadTasks();
            message("ow-task-message", "Task records updated.");

        } catch (error) {
            message("ow-task-message", errorText(error), true);

        } finally {
            state.taskBusy = false;
        }
    }

    // Browser notifications: only while this application is open.

    let notificationBusy = false;

    const delivered = new Set();

    async function pollNotifications() {
        if (
            notificationBusy ||
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) return;

        notificationBusy = true;

        try {
            const result = await api.request("/task-notifications");

            for (const item of result.notifications) {
                const key = `${item.task_id}-${item.reminder_at}`;

                if (!delivered.has(key)) {
                    new Notification("OpenWeed Task Reminder", {
                        body: item.title,
                        tag: `openweed-task-${item.task_id}`
                    });

                    delivered.add(key);
                }

                await post(`/tasks/${item.task_id}/notified`);
            }

        } catch (_) {
            // A notification failure must not interrupt the AI.

        } finally {
            notificationBusy = false;
        }
    }

    $("ow-task-tools").append(
        button("Refresh", refreshTasks),
        button("Add Task", () => openTaskForm(), true),
        button("Enable Browser Notifications", async () => {
            if (!("Notification" in window)) {
                message(
                    "ow-task-message",
                    "Browser notifications are not supported.",
                    true
                );
                return;
            }

            try {
                const permission =
                    await Notification.requestPermission();

                message(
                    "ow-task-message",
                    permission === "granted"
                        ? "Notifications enabled while OpenWeed is open."
                        : "Notification permission not granted.",
                    permission !== "granted"
                );

                if (permission === "granted") pollNotifications();

            } catch (error) {
                message(
                    "ow-task-message",
                    "Unable to enable browser notifications.", true
                );
            }
        })
    );

    $("ow-task-filter").addEventListener("change", renderTasks);

    let taskActive = false;

    new MutationObserver(() => {
        const active = tasksPage.classList.contains("active");

        if (active && !taskActive) refreshTasks();

        taskActive = active;

    }).observe(tasksPage, {
        attributes: true,
        attributeFilter: ["class"]
    });

    if (tasksPage.classList.contains("active")) refreshTasks();

    if (["localhost", "127.0.0.1"].includes(location.hostname)) {
        setInterval(pollNotifications, 60000);
        pollNotifications();
    }

})();
