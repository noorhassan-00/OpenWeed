const $ = id => document.getElementById(id);

let selectedImage = null;
let imageURL = null;
let resultImage = null;
let cameraStream = null;
let cameraRunning = false;
let cameraGeneration = 0;
let videoRunning = false;
let videoGeneration = 0;
let videoURL = null;
let classChart = null;
let performanceChart = null;
let inferenceQueue = Promise.resolve();

const results = {};

function emptyStats() {
    return {
        cotton: 0,
        weed: 0,
        objects: 0,
        conflicts: 0,
        unknown: 0,
        total: 0,
        confidenceSum: 0,
        history: [],
        species: {},
        growth: {}
    };
}

let stats = emptyStats();

const WEED_GUIDANCE = {
    "mollugo verticillata":
        "Remove young plants before seed production.",
    "amaranthus palmeri":
        "Prioritize early removal and prevent seed production.",
    "eclipta":
        "Remove plants early and manage excessive moisture.",
    "portulaca oleracea":
        "Remove entire plants and avoid leaving viable fragments.",
    "amaranthus tuberculatus":
        "Remove plants before seed production and monitor regrowth.",
    "euphorbia maculata":
        "Remove young plants before they spread and produce seeds.",
    "ipomoea indica":
        "Remove climbing vines carefully and monitor regrowth.",
    "eleusine indica":
        "Remove young grass plants before seed heads develop.",
    "sida rhombifolia":
        "Remove young plants, including their roots.",
    "senna obtusifolia":
        "Prioritize removal before flowering and pod development.",
    "physalis angulata":
        "Remove plants before fruit and seed development.",
    "ambrosia artemisiifolia":
        "Remove plants before flowering and seed production."
};

function refreshIcons() {
    if (window.lucide) lucide.createIcons();
}

function message(id, text, error = false) {
    const element = $(id);

    if (!element) return;

    element.textContent = text;
    element.classList.toggle("error", error);
}

function setText(id, value) {
    const element = $(id);

    if (element) element.textContent = value;
}

function showImage(id, source) {
    const img = document.createElement("img");

    img.src = source;
    img.alt = "Agricultural image";

    $(id).replaceChildren(img);

    return img;
}

// DETECTION INFORMATION

function getGuidance(item) {

    if (item.status === "conflict") {
        return "Conflicting predictions. Manual review required.";
    }

    if (item.status === "unknown") {
        return "Identify the weed manually before selecting a control method.";
    }

    if (item.class === "cotton") {
        return "Protect the crop. Do not target for weed removal.";
    }

    if (item.class === "objects") {
        return "Non-target object. No weed treatment.";
    }

    return WEED_GUIDANCE[item.scientific_name]
        || "Manual identification and agricultural review recommended.";
}

function getTiming(item) {

    if (
        item.class !== "weed" ||
        item.status !== "identified"
    ) {
        return "Not applicable until identification is confirmed.";
    }

    switch (item.growth_stage) {

        case "Seedling":
            return "Early intervention, after identification.";

        case "Vegetative":
            return "Before flowering and seed development.";

        case "Reproductive":
            return "Prioritize preventing further seed dispersal.";

        default:
            return "Manual growth-stage assessment required.";
    }
}

function renderPlantDetails(containerId, item) {

    const container = $(containerId);

    if (!container) return;

    container.replaceChildren();

    if (!item) {
        container.textContent =
            "Select a bounding box to view plant information.";
        return;
    }

    const heading = document.createElement("h3");

    heading.textContent =
        item.status === "conflict"
            ? "Detection conflict"
            : item.species || item.type;

    container.appendChild(heading);

    const fields = [
        ["Plant type", item.type],
        ["Common name", item.species],
        ["Scientific name", item.scientific_name],
        ["Detection confidence", item.confidence + "%"],
        ["Growth stage", item.growth_stage],
        [
            "Growth confidence",
            item.growth_confidence == null
                ? null
                : item.growth_confidence + "%"
        ],
        ["Identification status", item.status],
        ["Control method", getGuidance(item)],
        ["Treatment timing", getTiming(item)]
    ];

    const details = document.createElement("div");

    details.className = "plant-details-grid";

    fields.forEach(([label, value]) => {

        const field = document.createElement("div");

        field.className = "plant-detail-field";

        const title = document.createElement("span");
        title.className = "plant-detail-label";
        title.textContent = label;

        const content = document.createElement("strong");
        content.textContent = value ?? "—";

        field.append(title, content);
        details.appendChild(field);
    });

    container.appendChild(details);

    if (item.class === "weed") {

        const notice = document.createElement("p");

        notice.className = "plant-disclaimer";

        notice.textContent =
            "Experimental AI identification and growth-stage prediction. " +
            "Control guidance requires agricultural verification.";

        
    }
}

// CLICKABLE BOUNDING BOXES

function showDetectionResult(id, data, detailsId) {

    results[id] = data;

    const img = showImage(id, data.image);

    img.style.cursor = "crosshair";

    img.addEventListener("click", event => {

        const rect = img.getBoundingClientRect();

        const style = getComputedStyle(img);

        let renderedWidth = rect.width;
        let renderedHeight = rect.height;

        if (style.objectFit === "contain") {

            const scale = Math.min(
                rect.width / data.image_width,
                rect.height / data.image_height
            );

            renderedWidth = data.image_width * scale;
            renderedHeight = data.image_height * scale;
        }

        const offsetX = (rect.width - renderedWidth) / 2;
        const offsetY = (rect.height - renderedHeight) / 2;

        const x = (
            event.clientX - rect.left - offsetX
        ) * data.image_width / renderedWidth;

        const y = (
            event.clientY - rect.top - offsetY
        ) * data.image_height / renderedHeight;

        const matches = data.detections.filter(item => {

            const [x1, y1, x2, y2] = item.box;

            return (
                x >= x1 &&
                x <= x2 &&
                y >= y1 &&
                y <= y2
            );
        });

        matches.sort((a, b) => {

            const area = item =>
                (item.box[2] - item.box[0]) *
                (item.box[3] - item.box[1]);

            return area(a) - area(b);
        });

        renderPlantDetails(
            detailsId,
            matches[0] || null
        );
    });
}

// NAVIGATION

function navigate(page) {

    if (page !== "live") stopCamera();
    if (page !== "video") stopVideo();

    document.querySelectorAll(".page").forEach(el => {
        el.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(el => {
        el.classList.toggle(
            "active",
            el.dataset.page === page
        );
    });

    $("page-" + page).classList.add("active");

    const nav = document.querySelector(
        `.nav-item[data-page="${page}"]`
    );

    $("page-title").textContent =
        nav.textContent.trim();

    if (window.innerWidth <= 700) {
        $("sidebar").classList.remove("expanded");
        $("menu-toggle").setAttribute("aria-expanded", "false");
    }

    if (page === "analytics") updateCharts();

    window.scrollTo(0, 0);
}

document.querySelectorAll("[data-page]").forEach(btn => {
    btn.addEventListener(
        "click",
        () => navigate(btn.dataset.page)
    );
});

document.querySelectorAll("[data-go]").forEach(btn => {
    btn.addEventListener(
        "click",
        () => navigate(btn.dataset.go)
    );
});

// COLLAPSIBLE SIDEBAR

const sidebarMedia = window.matchMedia("(max-width: 700px)");

let sidebarPreference = null;

try {
    sidebarPreference = localStorage.getItem("openweed-sidebar");
} catch (error) {
    console.warn("Sidebar preference unavailable.");
}

function sidebarCollapsed() {
    return document.documentElement.dataset.sidebar === "collapsed";
}

function applySidebarPreference() {

    const collapsed = sidebarPreference
        ? sidebarPreference === "collapsed"
        : window.innerWidth <= 1000;

    document.documentElement.dataset.sidebar =
        collapsed ? "collapsed" : "expanded";

    if (sidebarMedia.matches) {
        $("menu-toggle").setAttribute(
            "aria-expanded",
            String($("sidebar").classList.contains("expanded"))
        );
    } else {
        $("menu-toggle").setAttribute(
            "aria-expanded",
            String(!collapsed)
        );
    }
}

$("menu-toggle").onclick = () => {

    if (sidebarMedia.matches) {

        const expanded =
            $("sidebar").classList.toggle("expanded");

        $("menu-toggle").setAttribute(
            "aria-expanded",
            String(expanded)
        );

        return;
    }

    sidebarPreference = sidebarCollapsed()
        ? "expanded"
        : "collapsed";

    try {
        localStorage.setItem(
            "openweed-sidebar",
            sidebarPreference
        );
    } catch (error) {
        console.warn("Sidebar preference could not be saved.");
    }

    applySidebarPreference();
};

window.addEventListener("resize", () => {

    if (!sidebarMedia.matches) {
        $("sidebar").classList.remove("expanded");
    }

    applySidebarPreference();
});

applySidebarPreference();

// LIGHT AND DARK MODE

function setTheme(theme) {

    document.documentElement.dataset.theme = theme;

    localStorage.setItem("openweed-theme", theme);

    $("theme-toggle").innerHTML =
        `<i data-lucide="${theme === "dark" ? "sun" : "moon"}"></i>`;

    refreshIcons();

    if ($("page-analytics").classList.contains("active")) {
        updateCharts();
    }
}

function toggleTheme() {

    setTheme(
        document.documentElement.dataset.theme === "dark"
            ? "light"
            : "dark"
    );
}

$("theme-toggle").onclick = toggleTheme;
$("settings-theme").onclick = toggleTheme;

setTheme(
    localStorage.getItem("openweed-theme") || "light"
);

// MODEL STATUS

async function checkStatus() {

    try {

        setText("model-status", "Loading AI models");

        await OpenWeedAI.init();

        setText("model-status", "All 3 models loaded");

        $("model-status").classList.add("online");

        setText(
            "arduino-status",
            "Arduino disconnected"
        );

    } catch (error) {

        setText("model-status", "Models unavailable");

        $("model-status").classList.remove("online");

        console.error(error);
    }
}

// SERIALIZED AI INFERENCE

async function detect(
    blob,
    simulation = false,
    precision = false
) {

    const confidence =
        Number($("confidence").value) / 100;

    const task = inferenceQueue.then(() =>

        OpenWeedAI.detect(
            blob,
            confidence,
            simulation,
            precision
        )
    );

    inferenceQueue = task.catch(() => {});

    return task;
}

function precisionEnabled(id) {
    return $(id)?.value === "precision";
}

// SESSION STATISTICS


let sourceRuns = {
    image: new Map(),
    live: new Map(),
    video: new Map()
};

let analyticsSource = "all";
let imageKeys = new WeakMap();
let nextImageKey = 0;

function imageKey(file) {
    if (!imageKeys.has(file)) {
        imageKeys.set(file, ++nextImageKey);
    }
    return imageKeys.get(file);
}

function overlap(a, b) {
    const w = Math.max(
        0,
        Math.min(a[2], b[2]) - Math.max(a[0], b[0])
    );

    const h = Math.max(
        0,
        Math.min(a[3], b[3]) - Math.max(a[1], b[1])
    );

    const area = r =>
        Math.max(0, r[2] - r[0]) *
        Math.max(0, r[3] - r[1]);

    return w * h / Math.max(
        1e-9,
        area(a) + area(b) - w * h
    );
}

function recordResult(data, source, key) {
    const runs = sourceRuns[source];
    let run = runs.get(key);

    if (!run || source === "image") {
        run = {
            tracks: [],
            frame: 0,
            history: []
        };

        runs.set(key, run);
    }

    run.frame++;

    const used = new Set();

    const detections = [...data.detections].sort(
        (a, b) => b.confidence - a.confidence
    );

    for (const item of detections) {
        const box = item.box.map(
            (v, i) => v / (
                i % 2
                    ? data.image_height
                    : data.image_width
            )
        );

        let match = null;
        let score = 0.3;

        for (const track of run.tracks) {
            if (
                used.has(track) ||
                run.frame - track.last > 5
            ) continue;

            const value = overlap(box, track.box);

            if (value >= score) {
                match = track;
                score = value;
            }
        }

        if (!match) {
            match = {};
            run.tracks.push(match);
        }

        Object.assign(match, {
            box,
            last: run.frame,
            item
        });

        used.add(match);
    }

    run.history.push(data.processing_ms);

    if (run.history.length > 100) {
        run.history.shift();
    }

    stats = aggregateStats("all");

    updateStats();
}

function aggregateStats(source) {
    const out = emptyStats();

    for (const name of Object.keys(sourceRuns)) {
        if (
            source !== "all" &&
            source !== name
        ) continue;

        for (const run of sourceRuns[name].values()) {
            for (const {item} of run.tracks) {
                out.total++;

                out.confidenceSum +=
                    Number(item.confidence) || 0;

                if (
                    item.status === "conflict" ||
                    item.class === "conflict"
                ) {
                    out.conflicts++;
                } else if (
                    ["cotton", "weed", "objects"]
                    .includes(item.class)
                ) {
                    out[item.class]++;
                }

                if (item.status === "unknown") {
                    out.unknown++;
                }

                if (
                    item.class === "weed" &&
                    item.status === "identified" &&
                    item.species
                ) {
                    out.species[item.species] =
                        (out.species[item.species] || 0) + 1;
                }

                if (
                    item.class === "weed" &&
                    item.growth_stage
                ) {
                    out.growth[item.growth_stage] =
                        (out.growth[item.growth_stage] || 0) + 1;
                }
            }

            out.history.push(...run.history);
        }
    }

    out.history = out.history.slice(-100);

    return out;
}

function updateStats() {

    setText("home-total", stats.total);
    setText("home-weeds", stats.weed);
    setText("home-conflicts", stats.conflicts);
    setText("home-unknown", stats.unknown);

    setText(
        "home-species",
        Object.keys(stats.species).length
    );

    setText(
        "home-confidence",
        stats.total
            ? (
                stats.confidenceSum / stats.total
            ).toFixed(1) + "%"
            : "—"
    );
}

// IMAGE DETECTION

$("browse-image").onclick = () => {
    $("image-input").click();
};

function selectImage(file) {

    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {

        message(
            "image-message",
            "Please select a JPG or PNG image.",
            true
        );

        return;
    }

    if (file.size > 10 * 1024 * 1024) {

        message(
            "image-message",
            "Image exceeds the 10 MB limit.",
            true
        );

        return;
    }

    selectedImage = file;

    if (imageURL) URL.revokeObjectURL(imageURL);

    imageURL = URL.createObjectURL(file);

    showImage("original-preview", imageURL);

    setText("result-preview", "Ready for analysis");
    setText("detection-table", "No detections yet.");

    renderPlantDetails("image-plant-details", null);

    resultImage = null;

    delete results["result-preview"];

    $("download-image").disabled = true;

    [
        "image-cotton",
        "image-weeds",
        "image-confidence",
        "image-time",
        "image-species",
        "image-conflicts",
        "image-unknown"
    ].forEach(id => setText(id, "—"));

    message("image-message", "Selected: " + file.name);
}

$("image-input").onchange = event => {
    selectImage(event.target.files[0]);
};

const dropZone = $("drop-zone");

dropZone.ondragover = event => {

    event.preventDefault();

    dropZone.classList.add("dragover");
};

dropZone.ondragleave = () => {
    dropZone.classList.remove("dragover");
};

dropZone.ondrop = event => {

    event.preventDefault();

    dropZone.classList.remove("dragover");

    selectImage(event.dataTransfer.files[0]);
};

$("confidence").oninput = event => {

    setText(
        "confidence-value",
        event.target.value + "%"
    );
};

$("analyze-image").onclick = async () => {

    if (!selectedImage) {

        message(
            "image-message",
            "Upload an image first.",
            true
        );

        return;
    }

    stopCamera();
    stopVideo();

    const input = selectedImage;

    $("analyze-image").disabled = true;
    $("download-image").disabled = true;

    $("result-preview").classList.add("loading");

    setText("result-preview", "Analyzing image...");

    renderPlantDetails("image-plant-details", null);

    message(
        "image-message",
        "Running all three AI models..."
    );

    try {

        const data = await detect(

            input,

            $("image-simulation").checked,

            precisionEnabled("image-mode")
        );

        if (input !== selectedImage) return;

        resultImage = data.image;

        showDetectionResult(
            "result-preview",
            data,
            "image-plant-details"
        );

        setText("image-cotton", data.counts.cotton);
        setText("image-weeds", data.counts.weed);
        setText("image-species", data.identified_species);
        setText("image-conflicts", data.conflict_count);
        setText("image-unknown", data.unknown_count);

        setText(
            "image-confidence",
            data.average_confidence === null
                ? "—"
                : data.average_confidence + "%"
        );

        setText(
            "image-time",
            (data.processing_ms / 1000).toFixed(2) + " s"
        );

        $("download-image").disabled = false;

        recordResult(data, "image", imageKey(input));

        renderDetectionTable(data.detections);

        let text = data.total
            ? `${data.total} detections | ${data.mode} Mode`
            : "No objects detected. Try another image.";

        if (data.simulation) {

            text += data.spray_recommended
                ? " | Simulation: SPRAY"
                : " | Simulation: OFF";
        }

        message("image-message", text);

    } catch (error) {

        if (input === selectedImage) {

            setText("result-preview", "Analysis failed");

            message(
                "image-message",
                error.message,
                true
            );
        }

    } finally {

        $("analyze-image").disabled = false;

        $("result-preview").classList.remove("loading");
    }
};

function renderDetectionTable(detections) {

    const container = $("detection-table");

    container.replaceChildren();

    if (!detections.length) {

        container.textContent = "No objects detected.";

        return;
    }

    const table = document.createElement("table");

    const header = table.insertRow();

    [
        "Type",
        "Species",
        "Growth stage",
        "Confidence"
    ].forEach(label => {

        const th = document.createElement("th");

        th.textContent = label;

        header.appendChild(th);
    });

    detections.forEach(item => {

        const row = table.insertRow();

        row.style.cursor = "pointer";

        row.tabIndex = 0;

        row.insertCell().textContent = item.type;

        row.insertCell().textContent =
            item.species || "—";

        row.insertCell().textContent =
            item.growth_stage || "—";

        row.insertCell().textContent =
            item.confidence + "%";

        const select = () => {

            renderPlantDetails(
                "image-plant-details",
                item
            );
        };

        row.onclick = select;

        row.onkeydown = event => {

            if (
                event.key === "Enter" ||
                event.key === " "
            ) {
                event.preventDefault();
                select();
            }
        };
    });

    container.appendChild(table);
}

$("download-image").onclick = () => {

    if (!resultImage) return;

    const link = document.createElement("a");

    link.href = resultImage;
    link.download = "openweed-v3-result.jpg";

    link.click();
};
// LIVE CAMERA DETECTION

$("start-camera").onclick = async () => {

    if (cameraRunning) return;

    stopVideo();

    const generation = ++cameraGeneration;

    $("start-camera").disabled = true;

    try {

        if (!navigator.mediaDevices?.getUserMedia) {

            throw new Error(
                "Camera requires localhost or HTTPS."
            );
        }

        const stream =
            await navigator.mediaDevices.getUserMedia({

                video: {
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: { ideal: "environment" }
                },

                audio: false
            });

        if (generation !== cameraGeneration) {

            stream.getTracks().forEach(
                track => track.stop()
            );

            return;
        }

        cameraStream = stream;

        $("camera-feed").srcObject = stream;

        await $("camera-feed").play();

        if (generation !== cameraGeneration) return;

        cameraRunning = true;

        setText("camera-status", "Camera on");

        $("camera-status").classList.add("online");

        renderPlantDetails("live-plant-details", null);

        message(
            "live-message",
            "Live detection active."
        );

        liveLoop(generation);

    } catch (error) {

        if (generation === cameraGeneration) {

            stopCamera();

            message(
                "live-message",
                error.message,
                true
            );
        }
    }
};

function stopCamera() {

    cameraGeneration++;

    cameraRunning = false;

    if (cameraStream) {

        cameraStream.getTracks().forEach(
            track => track.stop()
        );

        cameraStream = null;
    }

    $("camera-feed").srcObject = null;

    setText("camera-status", "Camera off");

    $("camera-status").classList.remove("online");

    setText("home-fps", "—");

    $("start-camera").disabled = false;
}

$("stop-camera").onclick = () => {

    stopCamera();

    message("live-message", "Camera stopped.");
};

// CAPTURE VIDEO FRAME

function captureFrame(video) {

    const canvas = document.createElement("canvas");

    const scale = Math.min(
        1,
        640 / video.videoWidth
    );

    canvas.width = Math.max(
        1,
        Math.round(video.videoWidth * scale)
    );

    canvas.height = Math.max(
        1,
        Math.round(video.videoHeight * scale)
    );

    canvas.getContext("2d").drawImage(

        video,

        0,
        0,

        canvas.width,
        canvas.height
    );

    return new Promise(resolve => {

        canvas.toBlob(
            resolve,
            "image/jpeg",
            0.85
        );
    });
}

// LIVE INFERENCE LOOP

async function liveLoop(generation) {

    if (
        !cameraRunning ||
        generation !== cameraGeneration
    ) return;

    const start = performance.now();

    try {

        const video = $("camera-feed");

        if (video.readyState >= 2) {

            const blob = await captureFrame(video);

            if (!blob) {

                throw new Error("Frame capture failed");
            }

            if (
                !cameraRunning ||
                generation !== cameraGeneration
            ) return;

            const data = await detect(

                blob,

                $("live-simulation").checked,

                precisionEnabled("live-mode")
            );

            if (
                !cameraRunning ||
                generation !== cameraGeneration
            ) return;

            showDetectionResult(

                "live-result",

                data,

                "live-plant-details"
            );

            recordResult(data, "live", generation);

            const fps = 1000 / (
                performance.now() - start + 100
            );

            setText("home-fps", fps.toFixed(1));

            setText(
                "live-cotton",
                data.counts.cotton
            );

            setText(
                "live-weeds",
                data.counts.weed
            );

            setText(
                "live-species",
                data.identified_species
            );

            setText(
                "live-conflicts",
                data.conflict_count
            );

            message(

                "live-message",

                `Cotton: ${data.counts.cotton} | ` +
                `Weeds: ${data.counts.weed} | ` +
                `Species: ${data.identified_species} | ` +
                `FPS: ${fps.toFixed(1)}`
            );
        }

    } catch (error) {

        if (generation === cameraGeneration) {

            stopCamera();

            message(
                "live-message",
                error.message,
                true
            );
        }

        return;
    }

    if (
        cameraRunning &&
        generation === cameraGeneration
    ) {

        setTimeout(
            () => liveLoop(generation),
            100
        );
    }
}

// VIDEO DETECTION

$("video-input").onchange = event => {

    const file = event.target.files[0];

    if (!file) return;

    stopVideo();

    if (videoURL) {

        URL.revokeObjectURL(videoURL);
    }

    videoURL = URL.createObjectURL(file);

    $("video-preview").src = videoURL;

    $("video-progress").value = 0;

    setText(
        "video-result",
        "Ready for analysis"
    );

    renderPlantDetails(
        "video-plant-details",
        null
    );

    delete results["video-result"];

    message(
        "video-message",
        "Video selected."
    );
};

function stopVideo() {

    videoGeneration++;

    videoRunning = false;

    const video = $("video-preview");

    if (video) video.pause();

    if ($("analyze-video")) {

        $("analyze-video").disabled = false;
    }

    if ($("video-input")) {

        $("video-input").disabled = false;
    }
}

function seekVideo(video, seconds) {

    return new Promise((resolve, reject) => {

        if (
            Math.abs(
                video.currentTime - seconds
            ) < 0.01 &&
            video.readyState >= 2
        ) {

            resolve();

            return;
        }

        const timer = setTimeout(() => {

            video.removeEventListener(
                "seeked",
                done
            );

            reject(
                new Error("Video seek timed out")
            );

        }, 5000);

        function done() {

            clearTimeout(timer);

            resolve();
        }

        video.addEventListener(

            "seeked",

            done,

            { once: true }
        );

        video.currentTime = seconds;
    });
}

$("analyze-video").onclick = async () => {

    const video = $("video-preview");

    if (!videoURL || video.readyState < 2) {

        message(

            "video-message",

            "Select a supported video first.",

            true
        );

        return;
    }

    if (videoRunning) return;

    stopCamera();

    const generation = ++videoGeneration;

    videoRunning = true;

    $("analyze-video").disabled = true;

    $("video-input").disabled = true;

    $("video-progress").value = 0;

    video.pause();

    renderPlantDetails(
        "video-plant-details",
        null
    );

    const precision =
        precisionEnabled("video-mode");

    try {

        if (
            !Number.isFinite(video.duration) ||
            video.duration <= 0
        ) {

            throw new Error("Invalid video duration");
        }

        const frames = Math.min(

            120,

            Math.max(
                1,
                Math.ceil(video.duration * 2)
            )
        );

        for (let i = 0; i < frames; i++) {

            if (
                !videoRunning ||
                generation !== videoGeneration
            ) return;

            const timestamp =
                video.duration * i / frames;

            await seekVideo(video, timestamp);

            if (
                !videoRunning ||
                generation !== videoGeneration
            ) return;

            const blob = await captureFrame(video);

            if (!blob) {

                throw new Error(
                    "Frame capture failed"
                );
            }

            if (
                !videoRunning ||
                generation !== videoGeneration
            ) return;

            const data = await detect(

                blob,

                false,

                precision
            );

            if (
                !videoRunning ||
                generation !== videoGeneration
            ) return;

            showDetectionResult(

                "video-result",

                data,

                "video-plant-details"
            );

            recordResult(data, "video", generation);

            $("video-progress").value =
                (i + 1) / frames * 100;

            setText(
                "video-cotton",
                data.counts.cotton
            );

            setText(
                "video-weeds",
                data.counts.weed
            );

            setText(
                "video-species",
                data.identified_species
            );

            setText(
                "video-conflicts",
                data.conflict_count
            );

            message(

                "video-message",

                `Frame ${i + 1}/${frames} | ` +
                `Cotton: ${data.counts.cotton} | ` +
                `Weeds: ${data.counts.weed} | ` +
                `Species: ${data.identified_species}`
            );
        }

        message(

            "video-message",

            `Analysis complete. ` +
            `${frames} sampled frames processed.`
        );

    } catch (error) {

        if (generation === videoGeneration) {

            message(

                "video-message",

                error.message,

                true
            );
        }

    } finally {

        if (generation === videoGeneration) {

            videoRunning = false;

            $("analyze-video").disabled = false;

            $("video-input").disabled = false;
        }
    }
};

if ($("stop-video")) {

    $("stop-video").onclick = () => {

        stopVideo();

        message(
            "video-message",
            "Video analysis stopped."
        );
    };
}

// ANALYTICS

let speciesChart = null;
let growthChart = null;

function updateCharts() {
    const stats = aggregateStats(analyticsSource);

    if (!window.Chart) return;

    if (classChart) classChart.destroy();

    if (performanceChart) {
        performanceChart.destroy();
    }

    if (speciesChart) speciesChart.destroy();

    if (growthChart) growthChart.destroy();

    const textColor = getComputedStyle(

        document.documentElement

    ).getPropertyValue("--text").trim();

    const options = {

        responsive: true,

        plugins: {

            legend: {

                labels: {
                    color: textColor
                }
            }
        },

        scales: {

            x: {

                ticks: {
                    color: textColor
                }
            },

            y: {

                beginAtZero: true,

                ticks: {
                    color: textColor
                }
            }
        }
    };

    // Plant detection distribution

    classChart = new Chart(

        $("class-chart"),

        {

            type: "bar",

            data: {

                labels: [
                    "Cotton",
                    "Weeds",
                    "Objects",
                    "Conflicts"
                ],

                datasets: [{

                    label: "Detection count",

                    data: [
                        stats.cotton,
                        stats.weed,
                        stats.objects,
                        stats.conflicts
                    ],

                    backgroundColor: [
                        "#43864b",
                        "#d99a28",
                        "#87928b",
                        "#dc2626"
                    ],

                    borderRadius: 7
                }]
            },

            options
        }
    );

    // Processing performance

    performanceChart = new Chart(

        $("performance-chart"),

        {

            type: "line",

            data: {

                labels: stats.history.map(
                    (_, i) => i + 1
                ),

                datasets: [{

                    label: "Processing time (ms)",

                    data: stats.history,

                    borderColor: "#79b84a",

                    tension: 0.3,

                    pointRadius: 2
                }]
            },

            options
        }
    );

    // Species distribution

    if ($("species-chart")) {

        const names = Object.keys(stats.species);

        speciesChart = new Chart(

            $("species-chart"),

            {

                type: "bar",

                data: {

                    labels: names,

                    datasets: [{

                        label: "Weed detections",

                        data: names.map(
                            name => stats.species[name]
                        ),

                        backgroundColor: "#d99a28",

                        borderRadius: 7
                    }]
                },

                options: {

                    ...options,

                    indexAxis: "y"
                }
            }
        );
    }

    // Growth-stage distribution

    if ($("growth-chart")) {

        growthChart = new Chart(

            $("growth-chart"),

            {

                type: "doughnut",

                data: {

                    labels: [
                        "Seedling",
                        "Vegetative",
                        "Reproductive"
                    ],

                    datasets: [{

                        data: [

                            stats.growth.Seedling || 0,

                            stats.growth.Vegetative || 0,

                            stats.growth.Reproductive || 0
                        ],

                        backgroundColor: [
                            "#9ccc65",
                            "#43864b",
                            "#d99a28"
                        ],

                        borderWidth: 0
                    }]
                },

                options: {

                    responsive: true,

                    plugins: {

                        legend: {

                            labels: {
                                color: textColor
                            }
                        }
                    }
                }
            }
        );
    }

    setText(
        "analytics-species",
        Object.keys(stats.species).length
    );

    setText(
        "analytics-conflicts",
        stats.conflicts
    );

    setText(
        "analytics-unknown",
        stats.unknown
    );

    setText(
        "analytics-total",
        stats.total
    );
}

// RESET ANALYTICS

$("reset-analytics").onclick = () => {
    sourceRuns = {
        image: new Map(),
        live: new Map(),
        video: new Map()
    };


    stats = emptyStats();

    updateStats();

    if (
        $("page-analytics").classList.contains("active")
    ) {

        updateCharts();
    }

    alert("Session analytics cleared.");
};

// CLEANUP

window.addEventListener("pagehide", () => {

    stopCamera();

    stopVideo();

    if (imageURL) {

        URL.revokeObjectURL(imageURL);
    }

    if (videoURL) {

        URL.revokeObjectURL(videoURL);
    }
});


// ANALYTICS SOURCE FILTER

const analyticsFilter = document.createElement("div");

analyticsFilter.style.cssText =
    "margin:0 0 16px;display:flex;gap:12px;" +
    "flex-wrap:wrap;align-items:center";

const filterLabel = document.createElement("label");
filterLabel.textContent = "Detection source";

const filterSelect = document.createElement("select");
filterSelect.id = "analytics-source";
filterLabel.htmlFor = filterSelect.id;

for (const [value, label] of [
    ["all", "All Sources"],
    ["image", "Image Detection"],
    ["live", "Live Camera"],
    ["video", "Video Detection"]
]) {
    filterSelect.add(new Option(label, value));
}

filterSelect.onchange = () => {
    analyticsSource = filterSelect.value;
    updateCharts();
};

const filterNote = document.createElement("small");

filterNote.textContent =
    "Estimated plant counts within each run.";

analyticsFilter.append(
    filterLabel,
    filterSelect,
    filterNote
);

$("page-analytics").prepend(analyticsFilter);

// INITIALIZE APPLICATION

refreshIcons();

updateStats();

checkStatus();