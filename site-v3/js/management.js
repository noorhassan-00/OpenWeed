
/* OpenWeed Management Modules */

(() => {
    "use strict";

    const modules = [
        {
            id: "detection-history",
            title: "Detection History",
            icon: "history",
            description: "View and manage previous AI detection records."
        },
        {
            id: "weed-treatment",
            title: "Weed Treatment",
            icon: "sprout",
            description: "Manage weed removal and treatment activities."
        },
        {
            id: "farm-dashboard",
            title: "Farm Dashboard",
            icon: "layout-grid",
            description: "Monitor agricultural operations and financial performance."
        },
        {
            id: "land-management",
            title: "Land Management",
            icon: "layers",
            description: "Manage farms, plots, leases and crop seasons."
        },
        {
            id: "expenses",
            title: "Expenses",
            icon: "receipt",
            description: "Track agricultural expenses and payments."
        },
        {
            id: "inventory",
            title: "Inventory",
            icon: "package",
            description: "Manage agricultural supplies and harvested crops."
        },
        {
            id: "trading-sales",
            title: "Trading & Sales",
            icon: "shopping-cart",
            description: "Manage buyers, crop sales and transactions."
        },
        {
            id: "udhaar-loans",
            title: "Udhaar & Loans",
            icon: "wallet",
            description: "Manage credit, loans and outstanding payments."
        },
        {
            id: "profit-loss",
            title: "Profit & Loss",
            icon: "chart-line",
            description: "Analyze agricultural revenue, expenses and profitability."
        },
        {
            id: "weather-alerts",
            title: "Weather Alerts",
            icon: "cloud-sun",
            description: "Monitor weather conditions and agricultural alerts."
        },
        {
            id: "task-reminders",
            title: "Task Reminders",
            icon: "calendar-check",
            description: "Schedule agricultural activities and payment reminders."
        },
        {
            id: "reports",
            title: "Reports",
            icon: "file-text",
            description: "Generate agricultural and financial reports."
        }
    ];

    function createIcon(name) {
        const icon = document.createElement("i");
        icon.setAttribute("data-lucide", name);
        return icon;
    }

    function createNavigationItem(module) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "nav-item management-nav-item";
        button.dataset.page = module.id;
        button.title = module.title;

        button.setAttribute("aria-label", module.title);

        const label = document.createElement("span");
        label.textContent = module.title;

        button.append(
            createIcon(module.icon),
            label
        );

        return button;
    }

    function createModulePage(module) {
        const section = document.createElement("section");

        section.className = "page management-page";
        section.id = `page-${module.id}`;

        const heading = document.createElement("h1");
        heading.textContent = module.title;

        const description = document.createElement("p");
        description.className = "subtitle";
        description.textContent = module.description;

        const panel = document.createElement("article");
        panel.className = "panel module-placeholder";

        const panelHeading = document.createElement("h3");
        panelHeading.textContent = module.title;

        const status = document.createElement("p");
        status.textContent =
            "This module is awaiting database integration.";

        panel.append(
            createIcon(module.icon),
            panelHeading,
            status
        );

        section.append(
            heading,
            description,
            panel
        );

        return section;
    }

    function initializeManagement() {
        const navigation =
            document.querySelector(".navigation");

        const pageContainer =
            document.querySelector(".page-container");

        if (!navigation || !pageContainer) {
            console.error(
                "OpenWeed: Management containers not found."
            );
            return;
        }

        // Prevent duplicate initialization.
        if (
            navigation.querySelector(
                '[data-page="detection-history"]'
            )
        ) {
            return;
        }

        // Locate the existing Insights section.
        const insightsLabel = Array.from(
            navigation.querySelectorAll(".nav-label")
        ).find(element =>
            element.textContent.trim() === "INSIGHTS"
        );

        const footer = pageContainer.querySelector("footer");

        if (!insightsLabel || !footer) {
            console.error(
                "OpenWeed: Management insertion point not found."
            );
            return;
        }

        // Prepare the complete Management navigation.
        const navigationFragment =
            document.createDocumentFragment();


        const pageFragment =
            document.createDocumentFragment();

        for (const module of modules) {
            navigationFragment.appendChild(
                createNavigationItem(module)
            );

            pageFragment.appendChild(
                createModulePage(module)
            );
        }

        // Remove the previous temporary Management page.
        navigation.querySelector(
            '[data-page="management"]'
        )?.remove();

        document.getElementById(
            "page-management"
        )?.remove();

        // Insert Management between Workspace and Insights.
        navigation.insertBefore(
            navigationFragment,
            insightsLabel
        );

        pageContainer.insertBefore(
            pageFragment,
            footer
        );

        console.info(
            "OpenWeed: All 12 Management modules initialized."
        );
    }

    initializeManagement();

})();
