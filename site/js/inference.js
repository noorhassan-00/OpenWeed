const OpenWeedAI = (() => {
    const SIZE = 416;
    const CLASSES = ["cotton", "objects", "weed"];

    const COLORS = {
        cotton: "#43a047",
        weed: "#ef9b28",
        objects: "#87928b"
    };

    let session = null;
    let loading = null;

    async function init() {
        if (session) return session;

        if (!loading) {
            loading = (async () => {
                ort.env.wasm.numThreads = 1;

                ort.env.wasm.wasmPaths =
                    "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";

                session = await ort.InferenceSession.create(
                    "./models/cotton_weed_v2.onnx",
                    {
                        executionProviders: ["wasm"],
                        graphOptimizationLevel: "all"
                    }
                );

                return session;
            })().catch(error => {
                loading = null;
                throw error;
            });
        }

        return loading;
    }

    function overlap(a, b) {
        const x1 = Math.max(a.box[0], b.box[0]);
        const y1 = Math.max(a.box[1], b.box[1]);
        const x2 = Math.min(a.box[2], b.box[2]);
        const y2 = Math.min(a.box[3], b.box[3]);

        const intersection =
            Math.max(0, x2 - x1) * Math.max(0, y2 - y1);

        const areaA =
            (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]);

        const areaB =
            (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]);

        return intersection /
            Math.max(areaA + areaB - intersection, 0.000001);
    }

    function suppress(predictions, threshold = 0.7) {
        predictions.sort((a, b) => b.score - a.score);

        const kept = [];

        for (const prediction of predictions) {
            const duplicate = kept.some(existing =>
                existing.class === prediction.class &&
                overlap(existing, prediction) > threshold
            );

            if (!duplicate) kept.push(prediction);

            if (kept.length >= 300) break;
        }

        return kept;
    }

    async function detect(blob, confidence = 0.5, simulation = false) {
        await init();

        const start = performance.now();
        const bitmap = await createImageBitmap(blob);

        const original = document.createElement("canvas");

        const displayScale = Math.min(
            1, 1920 / Math.max(bitmap.width, bitmap.height)
        );

        original.width = Math.round(bitmap.width * displayScale);
        original.height = Math.round(bitmap.height * displayScale);

        const ctx = original.getContext("2d");

        ctx.drawImage(
            bitmap, 0, 0, original.width, original.height
        );

        bitmap.close();

        const width = original.width;
        const height = original.height;

        const scale = Math.min(SIZE / width, SIZE / height);
        const resizedWidth = Math.round(width * scale);
        const resizedHeight = Math.round(height * scale);

        const padX = Math.floor((SIZE - resizedWidth) / 2);
        const padY = Math.floor((SIZE - resizedHeight) / 2);

        const inputCanvas = document.createElement("canvas");

        inputCanvas.width = SIZE;
        inputCanvas.height = SIZE;

        const inputCtx = inputCanvas.getContext("2d");

        inputCtx.fillStyle = "rgb(114,114,114)";
        inputCtx.fillRect(0, 0, SIZE, SIZE);

        inputCtx.drawImage(
            original,
            padX, padY,
            resizedWidth, resizedHeight
        );

        const pixels = inputCtx.getImageData(
            0, 0, SIZE, SIZE
        ).data;

        const area = SIZE * SIZE;
        const tensorData = new Float32Array(3 * area);

        for (let i = 0; i < area; i++) {
            tensorData[i] = pixels[i * 4] / 255;
            tensorData[area + i] = pixels[i * 4 + 1] / 255;
            tensorData[2 * area + i] = pixels[i * 4 + 2] / 255;
        }

        const tensor = new ort.Tensor(
            "float32", tensorData, [1, 3, SIZE, SIZE]
        );

        const outputs = await session.run({
            images: tensor
        });

        const output = outputs.output0;
        const values = output.data;
        const count = output.dims[2];

        const predictions = [];

        const clamp = (value, max) =>
            Math.max(0, Math.min(max, value));

        for (let i = 0; i < count; i++) {
            let bestClass = 0;
            let bestScore = 0;

            for (let c = 0; c < CLASSES.length; c++) {
                const score = values[(4 + c) * count + i];

                if (score > bestScore) {
                    bestScore = score;
                    bestClass = c;
                }
            }

            if (bestScore < confidence) continue;

            const cx = values[i];
            const cy = values[count + i];
            const w = values[2 * count + i];
            const h = values[3 * count + i];

            const x1 = clamp(
                (cx - w / 2 - padX) / scale, width
            );

            const y1 = clamp(
                (cy - h / 2 - padY) / scale, height
            );

            const x2 = clamp(
                (cx + w / 2 - padX) / scale, width
            );

            const y2 = clamp(
                (cy + h / 2 - padY) / scale, height
            );

            if (x2 <= x1 || y2 <= y1) continue;

            predictions.push({
                class: CLASSES[bestClass],
                score: bestScore,
                box: [x1, y1, x2, y2]
            });
        }

        const detections = suppress(predictions);

        const counts = {
            cotton: 0,
            weed: 0,
            objects: 0
        };

        const inside = new Set();

        const zone = [
            width * 0.35,
            height * 0.35,
            width * 0.65,
            height * 0.65
        ];

        const fontSize = Math.max(13, width / 65);

        ctx.font = `600 ${fontSize}px Arial`;
        ctx.lineWidth = Math.max(2, width / 350);

        for (const item of detections) {
            counts[item.class]++;

            const [x1, y1, x2, y2] = item.box;
            const color = COLORS[item.class];

            ctx.strokeStyle = color;

            ctx.strokeRect(
                x1, y1, x2 - x1, y2 - y1
            );

            const label =
                `${item.class} ${(item.score * 100).toFixed(0)}%`;

            const labelWidth =
                ctx.measureText(label).width + 12;

            const labelY = Math.max(0, y1 - fontSize - 8);

            ctx.fillStyle = color;

            ctx.fillRect(
                x1, labelY, labelWidth, fontSize + 8
            );

            ctx.fillStyle = "#ffffff";

            ctx.fillText(
                label, x1 + 6, labelY + fontSize + 2
            );

            if (
                x1 < zone[2] &&
                x2 > zone[0] &&
                y1 < zone[3] &&
                y2 > zone[1]
            ) {
                inside.add(item.class);
            }
        }

        const spray =
            simulation &&
            inside.size === 1 &&
            inside.has("weed");

        if (simulation) {
            ctx.strokeStyle = "#eab308";

            ctx.strokeRect(
                zone[0], zone[1],
                zone[2] - zone[0],
                zone[3] - zone[1]
            );

            ctx.fillStyle = spray ? "#b42318" : "#163d2b";
            ctx.fillRect(0, 0, width, fontSize + 16);

            ctx.fillStyle = "#ffffff";

            ctx.fillText(
                "SIMULATION: " + (spray ? "SPRAY" : "OFF"),
                10, fontSize + 6
            );
        }

        const average = detections.length
            ? detections.reduce(
                (sum, item) => sum + item.score * 100, 0
            ) / detections.length
            : null;

        return {
            image: original.toDataURL("image/jpeg", 0.92),
            counts,
            total: detections.length,
            average_confidence: average === null
                ? null : Number(average.toFixed(2)),
            processing_ms: Number(
                (performance.now() - start).toFixed(2)
            ),
            detections: detections.map(item => ({
                class: item.class,
                confidence: Number(
                    (item.score * 100).toFixed(2)
                ),
                box: item.box.map(Math.round)
            })),
            simulation,
            spray_recommended: spray
        };
    }

    return { init, detect };
})();
