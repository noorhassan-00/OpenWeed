const $ = id => document.getElementById(id);

let selectedImage = null;
let imageURL = null;
let resultImage = null;
let cameraStream = null;
let cameraRunning = false;
let cameraGeneration = 0;
let videoRunning = false;
let videoURL = null;
let classChart = null;
let performanceChart = null;

let stats = {
    cotton: 0,
    weed: 0,
    objects: 0,
    total: 0,
    confidenceSum: 0,
    history: []
};

function refreshIcons() {
    if (window.lucide) lucide.createIcons();
}

function message(id, text, error = false) {
    $(id).textContent = text;
    $(id).classList.toggle("error", error);
}

function showImage(id, source) {
    const img = document.createElement("img");
    img.src = source;
    img.alt = "Agricultural image";
    $(id).replaceChildren(img);
}

// NAVIGATION

function navigate(page) {
    if (page !== "live") stopCamera();

    document.querySelectorAll(".page").forEach(el => {
        el.classList.remove("active");
    });

    document.querySelectorAll(".nav-item").forEach(el => {
        el.classList.toggle("active", el.dataset.page === page);
    });

    $("page-" + page).classList.add("active");

    const nav = document.querySelector(
        `.nav-item[data-page="${page}"]`
    );

    $("page-title").textContent = nav.textContent.trim();
    $("sidebar").classList.remove("expanded");

    if (page === "analytics") updateCharts();

    window.scrollTo(0, 0);
}

document.querySelectorAll("[data-page]").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(btn => {
    btn.addEventListener("click", () => navigate(btn.dataset.go));
});

$("menu-toggle").onclick = () => {
    $("sidebar").classList.toggle("expanded");
};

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
            ? "light" : "dark"
    );
}

$("theme-toggle").onclick = toggleTheme;
$("settings-theme").onclick = toggleTheme;

setTheme(localStorage.getItem("openweed-theme") || "light");

// BACKEND STATUS


async function checkStatus() {
    try {
        $("model-status").textContent = "Loading AI model";

        await OpenWeedAI.init();

        $("model-status").textContent = "Model loaded";
        $("model-status").classList.add("online");

        $("arduino-status").textContent = "Arduino disconnected";

    } catch (error) {
        $("model-status").textContent = "Model unavailable";
        $("model-status").classList.remove("online");
        console.error(error);
    }
}

async function detect(blob, simulation = false) {
    return OpenWeedAI.detect(
        blob,
        Number($("confidence").value) / 100,
        simulation
    );
}

// SESSION STATISTICS

function recordResult(data) {
    stats.cotton += data.counts.cotton;
    stats.weed += data.counts.weed;
    stats.objects += data.counts.objects;
    stats.total += data.total;

    stats.confidenceSum +=
        (data.average_confidence || 0) * data.total;

    stats.history.push(data.processing_ms);

    if (stats.history.length > 100) {
        stats.history.shift();
    }

    updateStats();
}

function updateStats() {
    $("home-total").textContent = stats.total;
    $("home-weeds").textContent = stats.weed;

    $("home-confidence").textContent = stats.total
        ? (stats.confidenceSum / stats.total).toFixed(1) + "%"
        : "—";
}

// IMAGE DETECTION

$("browse-image").onclick = () => $("image-input").click();

function selectImage(file) {
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
        message("image-message", "Please select a JPG or PNG image.", true);
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        message("image-message", "Image exceeds the 10 MB limit.", true);
        return;
    }

    selectedImage = file;

    if (imageURL) URL.revokeObjectURL(imageURL);

    imageURL = URL.createObjectURL(file);

    showImage("original-preview", imageURL);

    $("result-preview").textContent = "Ready for analysis";
    $("detection-table").textContent = "No detections yet.";

    resultImage = null;
    $("download-image").disabled = true;

    ["image-cotton", "image-weeds", "image-confidence", "image-time"]
        .forEach(id => $(id).textContent = "—");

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
    $("confidence-value").textContent = event.target.value + "%";
};

$("analyze-image").onclick = async () => {
    if (!selectedImage) {
        message("image-message", "Upload an image first.", true);
        return;
    }

    const input = selectedImage;

    $("analyze-image").disabled = true;
    $("download-image").disabled = true;
    $("result-preview").classList.add("loading");
    $("result-preview").textContent = "Analyzing image...";

    message("image-message", "Running YOLO inference...");

    try {
        const data = await detect(
            input, $("image-simulation").checked
        );

        if (input !== selectedImage) return;

        resultImage = data.image;

        showImage("result-preview", data.image);

        $("image-cotton").textContent = data.counts.cotton;
        $("image-weeds").textContent = data.counts.weed;

        $("image-confidence").textContent =
            data.average_confidence === null
                ? "—" : data.average_confidence + "%";

        $("image-time").textContent = data.processing_ms + " ms";

        $("download-image").disabled = false;

        recordResult(data);
        renderDetectionTable(data.detections);

        let text = data.total
            ? `${data.total} objects detected.`
            : "No objects detected. Try another image or a lower confidence threshold.";

        if (data.simulation) {
            text += data.spray_recommended
                ? " Simulation: SPRAY."
                : " Simulation: OFF.";
        }

        message("image-message", text);

    } catch (error) {
        $("result-preview").textContent = "Analysis failed";
        message("image-message", error.message, true);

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

    ["Class", "Confidence"].forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        header.appendChild(th);
    });

    detections.forEach(item => {
        const row = table.insertRow();
        row.insertCell().textContent = item.class;
        row.insertCell().textContent = item.confidence + "%";
    });

    container.appendChild(table);
}

$("download-image").onclick = () => {
    if (!resultImage) return;

    const link = document.createElement("a");
    link.href = resultImage;
    link.download = "openweed-result.jpg";
    link.click();
};

// LIVE CAMERA DETECTION

$("start-camera").onclick = async () => {
    if (cameraRunning) return;

    const generation = ++cameraGeneration;
    $("start-camera").disabled = true;

    try {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("Camera requires localhost or HTTPS.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: { ideal: "environment" }
            },
            audio: false
        });

        if (generation !== cameraGeneration) {
            stream.getTracks().forEach(track => track.stop());
            return;
        }

        cameraStream = stream;
        $("camera-feed").srcObject = stream;

        await $("camera-feed").play();

        if (generation !== cameraGeneration) return;

        cameraRunning = true;

        $("camera-status").textContent = "Camera on";
        $("camera-status").classList.add("online");

        message("live-message", "Live detection active.");

        liveLoop(generation);

    } catch (error) {
        if (generation === cameraGeneration) {
            stopCamera();
            message("live-message", error.message, true);
        }
    }
};

function stopCamera() {
    cameraGeneration++;
    cameraRunning = false;

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    $("camera-feed").srcObject = null;
    $("camera-status").textContent = "Camera off";
    $("camera-status").classList.remove("online");
    $("home-fps").textContent = "—";
    $("start-camera").disabled = false;
}

$("stop-camera").onclick = () => {
    stopCamera();
    message("live-message", "Camera stopped.");
};

function captureFrame(video) {
    const canvas = $("capture-canvas");

    const scale = Math.min(1, 640 / video.videoWidth);

    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    canvas.getContext("2d").drawImage(
        video, 0, 0, canvas.width, canvas.height
    );

    return new Promise(resolve => {
        canvas.toBlob(resolve, "image/jpeg", 0.85);
    });
}

async function liveLoop(generation) {
    if (!cameraRunning || generation !== cameraGeneration) return;

    const start = performance.now();

    try {
        const video = $("camera-feed");

        if (video.readyState >= 2) {
            const blob = await captureFrame(video);

            if (!blob) throw new Error("Frame capture failed");

            const data = await detect(
                blob, $("live-simulation").checked
            );

            if (!cameraRunning || generation !== cameraGeneration) return;

            showImage("live-result", data.image);
            recordResult(data);

            const fps = 1000 / (performance.now() - start + 100);

            $("home-fps").textContent = fps.toFixed(1);

            message(
                "live-message",
                `Cotton: ${data.counts.cotton} | Weeds: ${data.counts.weed} | FPS: ${fps.toFixed(1)}`
            );
        }

    } catch (error) {
        if (generation === cameraGeneration) {
            stopCamera();
            message("live-message", error.message, true);
        }
        return;
    }

    if (cameraRunning && generation === cameraGeneration) {
        setTimeout(() => liveLoop(generation), 100);
    }
}

// VIDEO DETECTION

$("video-input").onchange = event => {
    const file = event.target.files[0];

    if (!file) return;

    if (videoURL) URL.revokeObjectURL(videoURL);

    videoURL = URL.createObjectURL(file);

    $("video-preview").src = videoURL;
    $("video-progress").value = 0;
    $("video-result").textContent = "Ready for analysis";

    message("video-message", "Video selected.");
};

function seekVideo(video, seconds) {
    return new Promise((resolve, reject) => {
        if (Math.abs(video.currentTime - seconds) < 0.01) {
            resolve();
            return;
        }

        const timer = setTimeout(() => {
            video.removeEventListener("seeked", done);
            reject(new Error("Video seek timed out"));
        }, 5000);

        function done() {
            clearTimeout(timer);
            resolve();
        }

        video.addEventListener("seeked", done, { once: true });
        video.currentTime = seconds;
    });
}

$("analyze-video").onclick = async () => {
    const video = $("video-preview");

    if (!videoURL || video.readyState < 2) {
        message("video-message", "Select a supported video first.", true);
        return;
    }

    if (videoRunning) return;

    videoRunning = true;

    $("analyze-video").disabled = true;
    $("video-input").disabled = true;

    video.pause();

    try {
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
            throw new Error("Invalid video duration");
        }

        const frames = Math.min(
            120, Math.max(1, Math.ceil(video.duration * 2))
        );

        for (let i = 0; i < frames; i++) {
            const timestamp = video.duration * i / frames;

            await seekVideo(video, timestamp);

            const blob = await captureFrame(video);

            if (!blob) throw new Error("Frame capture failed");

            const data = await detect(blob);

            showImage("video-result", data.image);
            recordResult(data);

            $("video-progress").value = (i + 1) / frames * 100;

            message(
                "video-message",
                `Frame ${i + 1}/${frames} | Cotton: ${data.counts.cotton} | Weeds: ${data.counts.weed}`
            );
        }

        message(
            "video-message",
            `Analysis complete. ${frames} sampled frames processed.`
        );

    } catch (error) {
        message("video-message", error.message, true);

    } finally {
        videoRunning = false;
        $("analyze-video").disabled = false;
        $("video-input").disabled = false;
    }
};

// ANALYTICS

function updateCharts() {
    if (!window.Chart) return;

    if (classChart) classChart.destroy();
    if (performanceChart) performanceChart.destroy();

    const textColor = getComputedStyle(
        document.documentElement
    ).getPropertyValue("--text").trim();

    const options = {
        responsive: true,
        plugins: {
            legend: { labels: { color: textColor } }
        },
        scales: {
            x: { ticks: { color: textColor } },
            y: {
                beginAtZero: true,
                ticks: { color: textColor }
            }
        }
    };

    classChart = new Chart($("class-chart"), {
        type: "bar",
        data: {
            labels: ["Cotton", "Weeds", "Objects"],
            datasets: [{
                label: "Detection count",
                data: [stats.cotton, stats.weed, stats.objects],
                backgroundColor: ["#43864b", "#d99a28", "#87928b"],
                borderRadius: 7
            }]
        },
        options
    });

    performanceChart = new Chart($("performance-chart"), {
        type: "line",
        data: {
            labels: stats.history.map((_, i) => i + 1),
            datasets: [{
                label: "Processing time (ms)",
                data: stats.history,
                borderColor: "#79b84a",
                tension: 0.3,
                pointRadius: 2
            }]
        },
        options
    });
}

$("reset-analytics").onclick = () => {
    stats = {
        cotton: 0,
        weed: 0,
        objects: 0,
        total: 0,
        confidenceSum: 0,
        history: []
    };

    updateStats();
    alert("Session analytics cleared.");
};

window.addEventListener("pagehide", stopCamera);

refreshIcons();
checkStatus();

