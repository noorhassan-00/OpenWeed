
/* OpenWeed Authenticated API and Module Loader */

(() => {
    "use strict";

    const BASE = "http://127.0.0.1:8000/api";

    if (
        location.hostname === "localhost" &&
        location.port === "8081"
    ) {
        location.replace(
            "http://127.0.0.1:8081" +
            location.pathname +
            location.search +
            location.hash
        );
    }

    const local =
        location.hostname === "127.0.0.1" &&
        location.port === "8081";

    const moduleDirectory = new URL(
        "./", document.currentScript.src
    );

    let authenticated = false;
    let reloading = false;

    async function request(endpoint, options = {}) {
        if (!local) {
            throw new Error(
                "Local backend installation required."
            );
        }

        const controller = new AbortController();

        const timeout = setTimeout(
            () => controller.abort(), 20000
        );

        try {
            const response = await fetch(
                `${BASE}${endpoint}`,
                {
                    ...options,
                    credentials: "include",
                    signal: controller.signal,
                    cache: "no-store"
                }
            );

            if (!response.ok) {
                const error = new Error(
                    `API error: ${response.status}`
                );

                error.status = response.status;

                try {
                    const data = await response.json();

                    error.detail = data.detail;
                } catch (_) {}

                if (
                    response.status === 401 &&
                    authenticated &&
                    endpoint !== "/auth/login" &&
                    !reloading
                ) {
                    authenticated = false;
                    reloading = true;
                    location.reload();
                }

                throw error;
            }

            return await response.json();

        } finally {
            clearTimeout(timeout);
        }
    }

    function post(endpoint, data = {}) {
        return request(endpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });
    }

    window.OpenWeedAPI = Object.freeze({
        request,
        getCrops: () => request("/crops"),
        getHealth: () => request("/health")
    });

    function el(tag, text = "") {
        const node = document.createElement(tag);

        node.textContent = text;

        return node;
    }

    function loginDialog(initialMessage = "") {
        const dialog = el("dialog");

        dialog.id = "ow-login-dialog";

        dialog.style.cssText = `
            width:min(420px, calc(100% - 32px));
            padding:32px;
            border:1px solid #49634f;
            border-radius:16px;
            background:#192820;
            color:#edf4ed;
            font:inherit;
            box-shadow:0 16px 64px rgba(0,0,0,.35);
        `;

        const style = el("style");

        style.textContent = `
            #ow-login-dialog::backdrop {
                background:rgba(12,23,17,.96);
            }

            #ow-login-dialog input,
            #ow-login-dialog button {
                box-sizing:border-box;
                width:100%;
                padding:13px;
                border-radius:8px;
                font:inherit;
            }
        `;

        document.head.appendChild(style);

        const heading = el("h1", "OpenWeed");

        heading.style.cssText =
            "color:#a5d68c;margin:0 0 8px;font-size:30px";

        const subtitle = el(
            "p", "Agricultural Management System"
        );

        const explanation = el(
            "p", "Sign in to access your local workspace."
        );

        const form = el("form");

        form.style.cssText =
            "display:grid;gap:14px;margin-top:24px";

        const label = el("label", "Account password");

        label.htmlFor = "ow-login-password";

        const password = el("input");

        password.type = "password";
        password.id = "ow-login-password";
        password.autocomplete = "current-password";
        password.required = true;
        password.maxLength = 128;

        password.style.cssText =
            "background:#24382b;color:white;border:1px solid #49634f";

        const submit = el("button", "Sign In");

        submit.type = "submit";

        submit.style.cssText =
            "background:#a5d68c;color:#173625;border:0;" +
            "font-weight:700;cursor:pointer";

        const status = el("p", initialMessage);

        status.setAttribute("role", "status");
        status.style.color = "#e6c4a0";

        const retry = el(
            "button", "Check Backend Connection"
        );

        retry.type = "button";

        retry.style.cssText =
            "background:transparent;color:#edf4ed;" +
            "border:1px solid #49634f;cursor:pointer";

        retry.onclick = () => location.reload();

        form.append(
            label, password, submit, status, retry
        );

        dialog.append(
            heading, subtitle, explanation, form
        );

        document.body.appendChild(dialog);

        dialog.addEventListener("cancel", event => {
            event.preventDefault();
        });

        form.addEventListener("submit", async event => {
            event.preventDefault();

            if (submit.disabled) return;

            submit.disabled = true;

            status.textContent = "Signing in...";

            try {
                await post("/auth/login", {
                    password: password.value
                });

                password.value = "";

                location.reload();

            } catch (error) {
                password.value = "";

                status.textContent =
                    typeof error.detail === "string"
                        ? error.detail
                        : "Unable to connect to the local backend.";

                password.focus();

            } finally {
                submit.disabled = false;
            }
        });

        dialog.showModal();
    }

    const statusBar = document.querySelector(
        ".status-bar"
    );

    let chip = null;

    if (statusBar) {
        chip = el(
            "span", "Connecting to database"
        );

        chip.id = "database-status";
        chip.className = "status-chip";
        chip.setAttribute("role", "status");

        const modelStatus = document.getElementById(
            "model-status"
        );

        if (modelStatus) {
            modelStatus.after(chip);
        } else {
            statusBar.prepend(chip);
        }
    }

    function setStatus(text, state = "") {
        if (!chip) return;

        chip.textContent = text;

        chip.className =
            "status-chip" +
            (state ? ` ${state}` : "");
    }

    let checking = false;

    async function checkConnection() {
        if (checking) return;

        checking = true;

        try {
            const health = await request("/health");

            if (authenticated) {
                const session = await request(
                    "/auth/session"
                );

                if (
                    !session.authenticated &&
                    !reloading
                ) {
                    authenticated = false;
                    reloading = true;
                    location.reload();
                    return;
                }
            }

            setStatus(
                health.database === "connected"
                    ? "Database connected"
                    : "Database unavailable",
                health.database === "connected"
                    ? "online"
                    : "warning"
            );

        } catch (error) {
            setStatus(
                error.status === 503
                    ? "Database unavailable"
                    : "Backend offline",
                "warning"
            );

        } finally {
            checking = false;
        }
    }

    function loadModule(filename) {
        return new Promise((resolve, reject) => {
            const script = document.createElement(
                "script"
            );

            script.src = new URL(
                filename, moduleDirectory
            ).href;

            script.onload = resolve;
            script.onerror = reject;

            document.head.appendChild(script);
        });
    }

    async function loadManagementModules() {
        const modules = [
            "operations.js",
            "business.js",
            "financial.js",
            "planning.js",
            "reports.js",
            "settings.js",
            "corrections.js"
        ];

        for (const filename of modules) {
            try {
                await loadModule(filename);

            } catch (error) {
                console.warn(
                    "OpenWeed module unavailable:",
                    filename
                );
            }
        }
    }

    async function initialize() {
        if (!local) {
    setStatus("Database requires local installation", "warning");
    await loadManagementModules();
    return;
}

        checkConnection();

        setInterval(checkConnection, 15000);

        try {
            const session = await request(
                "/auth/session"
            );

            authenticated =
                session.authenticated;

            if (!authenticated) {
                loginDialog();
                return;
            }

        } catch (error) {
            loginDialog(
                "Start the local backend to sign in."
            );
            return;
        }

        await loadManagementModules();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            {once: true}
        );
    } else {
        initialize();
    }

})();
