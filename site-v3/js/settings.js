
/* OpenWeed Account Settings and Preferences */

(() => {
    "use strict";

    const api = window.OpenWeedAPI;
    const page = document.getElementById("page-settings");

    if (!page || !api) return;

    const $ = id => document.getElementById(id);

    let preferences = null;
    let busy = false;

    function el(tag, cls = "", text = "") {
        const node = document.createElement(tag);
        node.className = cls;
        node.textContent = text;
        return node;
    }

    function section(title) {
        const node = el("section", "ow-land-panel");

        node.appendChild(el("h2", "", title));
        return node;
    }

    function message(text, error = false) {
        const node = $("ow-settings-message");

        node.textContent = text;
        node.className =
            "ow-land-message " + (error ? "error" : "success");
    }

    function post(endpoint, data = {}) {
        return api.request(endpoint, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(data)
        });
    }

    function errorText(error) {
        return typeof error.detail === "string"
            ? error.detail
            : "Unable to complete the request. Check the backend.";
    }

    function button(text, type = "button", primary = true) {
        const node = el(
            "button",
            "ow-land-button" + (primary ? "" : " secondary"),
            text
        );

        node.type = type;

        return node;
    }

    function field(form, name, label, type = "text", options = {}) {
        const wrapper = el("div", "ow-land-field");

        const node = document.createElement(
            type === "select" ? "select" : "input"
        );

        node.name = name;
        node.id = `ow-settings-${name}`;

        if (type !== "select") node.type = type;

        node.required = Boolean(options.required);

        if (options.maxLength) node.maxLength = options.maxLength;
        if (options.minLength) node.minLength = options.minLength;

        if (options.autocomplete) {
            node.autocomplete = options.autocomplete;
        }

        if (type === "select") {
            options.choices.forEach(([value, text]) => {
                node.appendChild(new Option(text, value));
            });
        }

        const labelNode = el("label", "", label);
        labelNode.htmlFor = node.id;

        wrapper.append(labelNode, node);
        form.appendChild(wrapper);

        return node;
    }

    function formValues(form) {
        return Object.fromEntries(new FormData(form));
    }

    function submit(form, label, handler) {
        const save = button(label, "submit");

        form.appendChild(save);

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (busy || !preferences) return;

            busy = true;
            save.disabled = true;

            try {
                await handler(formValues(form));

            } catch (error) {
                message(errorText(error), true);

            } finally {
                busy = false;
                save.disabled = false;
            }
        });
    }

    const wrapper = el("div", "ow-land");

    const status = el(
        "div",
        "ow-land-message",
        "Loading account settings..."
    );

    status.id = "ow-settings-message";
    status.setAttribute("role", "status");

    wrapper.appendChild(status);

    // PROFILE

    const profileSection = section("User Profile");
    const profileForm = el("form", "ow-land-form");

    const fullName = field(
        profileForm, "full_name", "Full Name",
        "text", {required: true, maxLength: 150}
    );

    const email = field(
        profileForm, "email", "Email Address",
        "email", {maxLength: 255}
    );

    const phone = field(
        profileForm, "phone", "Phone Number",
        "tel", {maxLength: 30}
    );

    submit(profileForm, "Save Profile", async data => {
        await post("/settings/profile", {
            full_name: data.full_name.trim(),
            email: data.email.trim() || null,
            phone: data.phone.trim() || null
        });

        message("Profile saved successfully.");
    });

    profileSection.appendChild(profileForm);
    wrapper.appendChild(profileSection);

    // PREFERENCES

    const preferenceSection = section("Workspace Preferences");
    const preferenceForm = el("form", "ow-land-form");

    const theme = field(
        preferenceForm, "theme", "Appearance", "select", {
            choices: [
                ["light", "Light"],
                ["dark", "Dark"]
            ]
        }
    );

    const land = field(
        preferenceForm, "land_unit", "Default Land Unit", "select", {
            choices: [
                ["acre", "Acres"],
                ["kanal", "Kanal"],
                ["marla", "Marla"]
            ]
        }
    );

    const weight = field(
        preferenceForm, "weight_unit", "Default Sale Weight Unit", "select", {
            choices: [
                ["kg", "Kilograms"],
                ["tonne", "Tonnes"]
            ]
        }
    );

    const city = field(
        preferenceForm, "weather_city", "Default Weather City",
        "text", {maxLength: 100}
    );

    const notifications = field(
        preferenceForm,
        "notifications_enabled",
        "Task Notifications",
        "select", {
            choices: [
                ["true", "Enabled"],
                ["false", "Disabled"]
            ]
        }
    );

    preferenceSection.appendChild(
        el("p", "", "Currency: PKR | Time zone: Asia/Karachi")
    );

    function applyTheme(value) {
        if (typeof window.setTheme === "function") {
            window.setTheme(value);
        }
    }

    function applyLandUnit() {
        if (!preferences) return;

        const selector = $("ow-land-unit");

        if (
            selector &&
            Array.from(selector.options).some(
                option => option.value === preferences.land_unit
            )
        ) {
            selector.value = preferences.land_unit;

            selector.dispatchEvent(
                new Event("change", {bubbles: true})
            );
        }
    }

    function applyWeatherCity() {
        if (!preferences) return;

        const input = $("ow-weather-city");

        if (input) {
            input.value = preferences.weather_city || "";
        }
    }

    // Apply the saved weight preference to newly opened sale forms.
    const initializedSaleFields = new WeakSet();

    function applySaleWeight() {
        if (!preferences) return;

        const salePage = $("page-trading-sales");
        const selector = salePage?.querySelector(
            'select[name="unit"]'
        );

        if (!selector || initializedSaleFields.has(selector)) {
            return;
        }

        if (!Array.from(selector.options).some(
            option => option.value === preferences.weight_unit
        )) {
            return;
        }

        initializedSaleFields.add(selector);

        selector.value = preferences.weight_unit;

        selector.dispatchEvent(
            new Event("change", {bubbles: true})
        );
    }

    submit(preferenceForm, "Save Preferences", async data => {
        const updated = {
            theme: data.theme,
            land_unit: data.land_unit,
            weight_unit: data.weight_unit,
            weather_city: data.weather_city.trim() || null,
            notifications_enabled:
                data.notifications_enabled === "true"
        };

        await post("/settings/preferences", updated);

        preferences = updated;

        applyTheme(updated.theme);
        applyLandUnit();
        applyWeatherCity();

        message("Workspace preferences saved.");
    });

    preferenceSection.appendChild(preferenceForm);
    wrapper.appendChild(preferenceSection);

    // ACCOUNT SECURITY

    const securitySection = section("Account Security");

    securitySection.appendChild(
        el("p", "",
            "Passwords are stored as salted hashes. " +
            "Changing your password signs you out.")
    );

    const passwordForm = el("form", "ow-land-form");

    field(
        passwordForm, "current_password", "Current Password",
        "password", {
            required: true,
            maxLength: 128,
            autocomplete: "current-password"
        }
    );

    field(
        passwordForm, "new_password", "New Password",
        "password", {
            required: true,
            minLength: 12,
            maxLength: 128,
            autocomplete: "new-password"
        }
    );

    field(
        passwordForm, "confirm_password", "Confirm New Password",
        "password", {
            required: true,
            minLength: 12,
            maxLength: 128,
            autocomplete: "new-password"
        }
    );

    submit(passwordForm, "Change Password", async data => {
        if (data.new_password !== data.confirm_password) {
            message("New passwords do not match.", true);
            return;
        }

        try {
            await post("/settings/password", {
                current_password: data.current_password,
                new_password: data.new_password
            });

            location.reload();

        } finally {
            passwordForm.reset();
        }
    });

    const logout = button("Sign Out", "button", false);

    logout.onclick = async () => {
        if (busy) return;

        logout.disabled = true;

        try {
            await post("/auth/logout");
            location.reload();

        } catch (error) {
            message(errorText(error), true);
            logout.disabled = false;
        }
    };

    securitySection.append(
        passwordForm,
        logout
    );

    wrapper.appendChild(securitySection);

    // DATABASE STATUS

    const databaseSection = section("Database Connection");

    const connectionStatus = el(
        "p", "", "Checking connection..."
    );

    const refreshConnection = button(
        "Check Connection", "button", false
    );

    async function checkConnection() {
        refreshConnection.disabled = true;

        try {
            const health = await api.getHealth();

            connectionStatus.textContent =
                health.database === "connected"
                    ? "MySQL database connected."
                    : "Database unavailable.";

        } catch (_) {
            connectionStatus.textContent =
                "Backend or database unavailable.";

        } finally {
            refreshConnection.disabled = false;
        }
    }

    refreshConnection.onclick = checkConnection;

    databaseSection.append(
        connectionStatus,
        el("p", "", "Local management API — port 8000"),
        refreshConnection
    );

    wrapper.appendChild(databaseSection);

    // BACKUP AND RECOVERY

    const backupSection = section("Backup & Restore");

    backupSection.append(
        el("p", "",
            "A complete backup includes the MySQL database " +
            "and the saved scan-image directory."),
        el("p", "",
            "Database backups and recovery are performed through " +
            "the MySQL administrator tools."),
        el("p", "",
            "Saved image directory: backend/storage"),
        el("p", "",
            "Use Reports to export business records as CSV or PDF. " +
            "Reports are not substitutes for complete backups."),
        el("p", "",
            "Stop the backend before backup or recovery. " +
            "Restore to a separate database and verify it first.")
    );

    wrapper.appendChild(backupSection);

    // Preserve the existing settings-theme and reset-analytics
    // buttons and their original event handlers.
    page.appendChild(wrapper);

    async function loadSettings(initial = false) {
        try {
            const data = await api.request("/settings");

            preferences = data.preferences;

            fullName.value = data.profile.full_name || "";
            email.value = data.profile.email || "";
            phone.value = data.profile.phone || "";

            theme.value = initial
                ? preferences.theme
                : document.documentElement.dataset.theme ||
                    preferences.theme;

            land.value = preferences.land_unit;
            weight.value = preferences.weight_unit;
            city.value = preferences.weather_city || "";

            notifications.value =
                preferences.notifications_enabled ? "true" : "false";

            if (initial) {
                if (!localStorage.getItem("openweed-theme")) {
                    applyTheme(preferences.theme);
                }

                theme.value =
                    document.documentElement.dataset.theme ||
                    preferences.theme;

                applyLandUnit();
                applyWeatherCity();
                applySaleWeight();
            }

            message("Account settings loaded.");
            checkConnection();

        } catch (error) {
            message(errorText(error), true);
        }
    }

    const salePage = $("page-trading-sales");

    if (salePage) {
        new MutationObserver(applySaleWeight).observe(
            salePage,
            {
                childList: true,
                subtree: true
            }
        );
    }

    let wasActive = false;

    new MutationObserver(() => {
        const active = page.classList.contains("active");

        if (active && !wasActive && !busy) {
            loadSettings();
        }

        wasActive = active;

    }).observe(page, {
        attributes: true,
        attributeFilter: ["class"]
    });

    new MutationObserver(() => {
        theme.value =
            document.documentElement.dataset.theme || "light";

    }).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"]
    });

    loadSettings(true);

})();
