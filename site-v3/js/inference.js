const OpenWeedAI = (() => {

    const CROP_CLASSES = ["cotton", "objects", "weed"];

    const SPECIES = [
        ["mollugo verticillata", "Carpetweed"],
        ["amaranthus palmeri", "Palmer amaranth"],
        ["eclipta", "Eclipta"],
        ["portulaca oleracea", "Purslane"],
        ["amaranthus tuberculatus", "Waterhemp"],
        ["euphorbia maculata", "Spotted spurge"],
        ["ipomoea indica", "Morning glory"],
        ["eleusine indica", "Goosegrass"],
        ["sida rhombifolia", "Arrowleaf sida"],
        ["senna obtusifolia", "Sicklepod"],
        ["physalis angulata", "Groundcherry"],
        ["ambrosia artemisiifolia", "Common ragweed"]
    ];

    const STAGES = [
        "Reproductive",
        "Seedling",
        "Vegetative"
    ];

    const COLORS = {
        cotton: "#43a047",
        weed: "#ef9b28",
        objects: "#87928b",
        unknown: "#87928b",
        conflict: "#dc2626"
    };

    const TILE_SIZE = 640;
    const OVERLAP = 160;

    let sessions = null;
    let loading = null;

    // Load all three AI models
    async function init() {

        if (sessions) return sessions;

        if (!loading) {

            loading = (async () => {

                ort.env.wasm.numThreads = 1;

                ort.env.wasm.wasmPaths =
                    "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";

                const options = {
                    executionProviders: ["wasm"],
                    graphOptimizationLevel: "all"
                };

                const crop = await ort.InferenceSession.create(
                    "./models/cotton_weed_v2.onnx",
                    options
                );

                const species = await ort.InferenceSession.create(
                    "./models/openweed_v3_species.onnx",
                    options
                );

                const growth = await ort.InferenceSession.create(
                    "./models/openweed_growth_stage.onnx",
                    options
                );

                sessions = { crop, species, growth };

                return sessions;

            })().catch(error => {

                loading = null;
                throw error;

            });
        }

        return loading;
    }

    function canvas(width, height) {

        const element = document.createElement("canvas");

        element.width = width;
        element.height = height;

        return element;
    }

    function clamp(value, max) {

        return Math.max(0, Math.min(max, value));
    }

    // Convert image into model input
    function toTensor(source) {

        const width = source.width;
        const height = source.height;

        const pixels = source
            .getContext("2d")
            .getImageData(0, 0, width, height)
            .data;

        const area = width * height;
        const data = new Float32Array(area * 3);

        for (let i = 0; i < area; i++) {

            data[i] = pixels[i * 4] / 255;

            data[area + i] =
                pixels[i * 4 + 1] / 255;

            data[area * 2 + i] =
                pixels[i * 4 + 2] / 255;
        }

        return new ort.Tensor(
            "float32",
            data,
            [1, 3, height, width]
        );
    }

    // Bounding box intersection
    function intersection(a, b) {

        const x1 = Math.max(a[0], b[0]);
        const y1 = Math.max(a[1], b[1]);

        const x2 = Math.min(a[2], b[2]);
        const y2 = Math.min(a[3], b[3]);

        return Math.max(0, x2 - x1) *
               Math.max(0, y2 - y1);
    }

    function area(box) {

        return Math.max(0, box[2] - box[0]) *
               Math.max(0, box[3] - box[1]);
    }

    function iou(a, b) {

        const shared = intersection(a, b);

        return shared / Math.max(
            area(a) + area(b) - shared,
            0.000001
        );
    }

    function overlapRatio(a, b) {

        return intersection(a, b) / Math.max(
            Math.min(area(a), area(b)),
            0.000001
        );
    }

    // Remove duplicate detections
    function suppress(
        predictions,
        threshold = 0.45,
        classAware = true
    ) {

        predictions.sort((a, b) => b.score - a.score);

        const kept = [];

        for (const prediction of predictions) {

            const duplicate = kept.some(existing =>

                (!classAware ||
                    existing.classId === prediction.classId) &&

                iou(existing.box, prediction.box) > threshold
            );

            if (!duplicate) {

                kept.push(prediction);
            }

            if (kept.length >= 300) break;
        }

        return kept;
    }

    // Run an object detection model
    async function runDetector(
        source,
        session,
        size,
        classCount,
        confidence,
        offsetX = 0,
        offsetY = 0
    ) {

        const width = source.width;
        const height = source.height;

        const scale = Math.min(
            size / width,
            size / height
        );

        const resizedWidth = Math.round(width * scale);
        const resizedHeight = Math.round(height * scale);

        const padX = Math.floor(
            (size - resizedWidth) / 2
        );

        const padY = Math.floor(
            (size - resizedHeight) / 2
        );

        const input = canvas(size, size);
        const ctx = input.getContext("2d");

        ctx.fillStyle = "rgb(114,114,114)";
        ctx.fillRect(0, 0, size, size);

        ctx.drawImage(
            source,
            padX,
            padY,
            resizedWidth,
            resizedHeight
        );

        const tensor = toTensor(input);

        const outputs = await session.run({
            [session.inputNames[0]]: tensor
        });

        const output = outputs[session.outputNames[0]];

        if (
            output.dims.length !== 3 ||
            output.dims[1] !== 4 + classCount
        ) {

            throw new Error(
                "Unexpected detection model output: " +
                output.dims.join(", ")
            );
        }

        const values = output.data;
        const count = output.dims[2];

        const predictions = [];

        for (let i = 0; i < count; i++) {

            let bestClass = 0;
            let bestScore = 0;

            for (let c = 0; c < classCount; c++) {

                const score =
                    values[(4 + c) * count + i];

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
                (cx - w / 2 - padX) / scale,
                width
            );

            const y1 = clamp(
                (cy - h / 2 - padY) / scale,
                height
            );

            const x2 = clamp(
                (cx + w / 2 - padX) / scale,
                width
            );

            const y2 = clamp(
                (cy + h / 2 - padY) / scale,
                height
            );

            if (x2 <= x1 || y2 <= y1) continue;

            predictions.push({

                classId: bestClass,

                score: bestScore,

                box: [
                    x1 + offsetX,
                    y1 + offsetY,
                    x2 + offsetX,
                    y2 + offsetY
                ]
            });
        }

        return predictions;
    }

    // Generate precision-mode tile positions
    function tilePositions(length) {

        if (length <= TILE_SIZE) return [0];

        const positions = [];

        const step = TILE_SIZE - OVERLAP;

        for (
            let p = 0;
            p <= length - TILE_SIZE;
            p += step
        ) {

            positions.push(p);
        }

        const last = length - TILE_SIZE;

        if (positions[positions.length - 1] !== last) {

            positions.push(last);
        }

        return positions;
    }

    // Classify individual weed growth stage
    async function classifyGrowth(source, box) {

        const x1 = clamp(
            Math.floor(box[0]), source.width
        );

        const y1 = clamp(
            Math.floor(box[1]), source.height
        );

        const x2 = clamp(
            Math.ceil(box[2]), source.width
        );

        const y2 = clamp(
            Math.ceil(box[3]), source.height
        );

        const width = x2 - x1;
        const height = y2 - y1;

        if (width <= 0 || height <= 0) {

            return {
                stage: null,
                confidence: null
            };
        }

        const size = 224;

        const input = canvas(size, size);
        const ctx = input.getContext("2d");

        // Resize shortest edge and center crop,
        // matching YOLO classification preprocessing.
        const scale = size / Math.min(width, height);

        const resizedWidth = width * scale;
        const resizedHeight = height * scale;

        ctx.drawImage(

            source,

            x1,
            y1,
            width,
            height,

            (size - resizedWidth) / 2,
            (size - resizedHeight) / 2,

            resizedWidth,
            resizedHeight
        );

        const tensor = toTensor(input);

        const outputs = await sessions.growth.run({

            [sessions.growth.inputNames[0]]: tensor
        });

        const values =
            outputs[sessions.growth.outputNames[0]].data;

        if (values.length !== STAGES.length) {

            throw new Error(
                "Unexpected growth-stage model output"
            );
        }

        let best = 0;

        for (let i = 1; i < values.length; i++) {

            if (values[i] > values[best]) {

                best = i;
            }
        }

        return {

            stage: STAGES[best],

            confidence: Number(
                (values[best] * 100).toFixed(2)
            )
        };
    }

    // Main detection pipeline
    async function detect(
        blob,
        confidence = 0.5,
        simulation = false,
        precision = false
    ) {

        await init();

        const start = performance.now();

        const bitmap = await createImageBitmap(blob);

        const displayScale = Math.min(
            1,
            1920 / Math.max(bitmap.width, bitmap.height)
        );

        const original = canvas(

            Math.max(
                1,
                Math.round(bitmap.width * displayScale)
            ),

            Math.max(
                1,
                Math.round(bitmap.height * displayScale)
            )
        );

        original.getContext("2d").drawImage(

            bitmap,

            0,
            0,

            original.width,
            original.height
        );

        bitmap.close();

        const width = original.width;
        const height = original.height;

        // Keep original image clean for AI inference
        const annotated = canvas(width, height);

        const ctx = annotated.getContext("2d");

        ctx.drawImage(original, 0, 0);

        // Model 1: cotton, objects and general weeds
        const cropPredictions = suppress(

            await runDetector(
                original,
                sessions.crop,
                416,
                CROP_CLASSES.length,
                confidence
            ),

            0.7
        ).map(item => ({

            ...item,

            class: CROP_CLASSES[item.classId]
        }));

        const cotton = cropPredictions.filter(
            item => item.class === "cotton"
        );

        const generalWeeds = cropPredictions.filter(
            item => item.class === "weed"
        );

        const objects = cropPredictions.filter(
            item => item.class === "objects"
        );

        // Model 2: weed species detection
        let speciesPredictions = await runDetector(

            original,
            sessions.species,
            640,
            SPECIES.length,
            confidence
        );

        // Additional tiled detection in Precision Mode
        if (
            precision &&
            (width > TILE_SIZE || height > TILE_SIZE)
        ) {

            const xs = tilePositions(width);
            const ys = tilePositions(height);

            for (const y of ys) {

                for (const x of xs) {

                    const tileWidth = Math.min(
                        TILE_SIZE,
                        width - x
                    );

                    const tileHeight = Math.min(
                        TILE_SIZE,
                        height - y
                    );

                    const tile = canvas(
                        tileWidth,
                        tileHeight
                    );

                    tile.getContext("2d").drawImage(

                        original,

                        x,
                        y,
                        tileWidth,
                        tileHeight,

                        0,
                        0,
                        tileWidth,
                        tileHeight
                    );

                    const results = await runDetector(

                        tile,
                        sessions.species,
                        640,
                        SPECIES.length,
                        confidence,
                        x,
                        y
                    );

                    speciesPredictions.push(...results);
                }
            }
        }

        speciesPredictions = suppress(
            speciesPredictions,
            0.45,
            false
        );

        const detections = [];

        // Cotton detections
        for (const item of cotton) {

            detections.push({

                ...item,

                class: "cotton",
                type: "Crop",
                species: "Cotton",
                scientific_name: null,
                growth_stage: null,
                growth_confidence: null,
                status: "identified",
                color: COLORS.cotton
            });
        }

        // Other objects
        for (const item of objects) {

            detections.push({

                ...item,

                class: "objects",
                type: "Object",
                species: null,
                scientific_name: null,
                growth_stage: null,
                growth_confidence: null,
                status: "object",
                color: COLORS.objects
            });
        }

        // Species and growth-stage integration
        for (const item of speciesPredictions) {

            const conflict = cotton.some(crop =>

                overlapRatio(item.box, crop.box) >= 0.3
            );

            const [scientificName, commonName] =
                SPECIES[item.classId];

            if (conflict) {

                detections.push({

                    ...item,

                    class: "conflict",
                    type: "Uncertain",
                    species: commonName,
                    scientific_name: scientificName,
                    growth_stage: null,
                    growth_confidence: null,
                    status: "conflict",
                    color: COLORS.conflict
                });

                continue;
            }

            // Model 3: growth-stage classification
            const growth = await classifyGrowth(
                original,
                item.box
            );

            detections.push({

                ...item,

                class: "weed",
                type: "Weed",
                species: commonName,
                scientific_name: scientificName,
                growth_stage: growth.stage,
                growth_confidence: growth.confidence,
                status: "identified",
                color: COLORS.weed
            });
        }

        // General weeds without species identification
        for (const item of generalWeeds) {

            const matched = speciesPredictions.some(
                species =>

                    overlapRatio(
                        item.box,
                        species.box
                    ) >= 0.3
            );

            if (matched) continue;

            const conflict = cotton.some(crop =>

                overlapRatio(item.box, crop.box) >= 0.3
            );

            if (conflict) {

                detections.push({

                    ...item,

                    class: "conflict",
                    type: "Uncertain",
                    species: null,
                    scientific_name: null,
                    growth_stage: null,
                    growth_confidence: null,
                    status: "conflict",
                    color: COLORS.conflict
                });

                continue;
            }

            const growth = await classifyGrowth(
                original,
                item.box
            );

            detections.push({

                ...item,

                class: "weed",
                type: "Weed",
                species: "Unknown weed",
                scientific_name: null,
                growth_stage: growth.stage,
                growth_confidence: growth.confidence,
                status: "unknown",
                color: COLORS.unknown
            });
        }

        // Detection statistics
        const counts = {
            cotton: 0,
            weed: 0,
            objects: 0
        };

        const speciesCounts = {};
        const growthCounts = {

            Seedling: 0,
            Vegetative: 0,
            Reproductive: 0
        };

        let unknownCount = 0;
        let conflictCount = 0;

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

        // Draw confidence-only bounding boxes
        for (const item of detections) {

            if (item.class in counts) {

                counts[item.class]++;
            }

            if (item.status === "conflict") {

                conflictCount++;
            }

            if (item.status === "unknown") {

                unknownCount++;
            }

            if (
                item.class === "weed" &&
                item.status === "identified"
            ) {

                speciesCounts[item.species] =
                    (speciesCounts[item.species] || 0) + 1;
            }

            if (item.growth_stage) {

                growthCounts[item.growth_stage]++;
            }

            const [x1, y1, x2, y2] = item.box;

            ctx.strokeStyle = item.color;

            ctx.strokeRect(

                x1,
                y1,

                x2 - x1,
                y2 - y1
            );

            // Only confidence — no names or IDs
            const label =
                `${(item.score * 100).toFixed(0)}%`;

            const labelWidth =
                ctx.measureText(label).width + 12;

            const labelHeight = fontSize + 8;

            const labelX = Math.max(
                0,
                Math.min(x1, width - labelWidth)
            );

            const labelY = Math.max(
                0,
                y1 - labelHeight
            );

            ctx.fillStyle = item.color;

            ctx.fillRect(

                labelX,
                labelY,

                labelWidth,
                labelHeight
            );

            ctx.fillStyle = "#ffffff";

            ctx.fillText(

                label,

                labelX + 6,
                labelY + fontSize + 2
            );

            if (
                x1 < zone[2] &&
                x2 > zone[0] &&
                y1 < zone[3] &&
                y2 > zone[1]
            ) {

                inside.add(

                    item.status === "unknown"
                        ? "unknown"
                        : item.class
                );
            }
        }

        // Simulation only
        const spray =

            simulation &&
            inside.size === 1 &&
            inside.has("weed");

        if (simulation) {

            ctx.strokeStyle = "#eab308";

            ctx.strokeRect(

                zone[0],
                zone[1],

                zone[2] - zone[0],
                zone[3] - zone[1]
            );

            ctx.fillStyle = spray
                ? "#b42318"
                : "#163d2b";

            ctx.fillRect(
                0, 0, width, fontSize + 16
            );

            ctx.fillStyle = "#ffffff";

            ctx.fillText(

                "SIMULATION: " +
                    (spray ? "SPRAY" : "OFF"),

                10,
                fontSize + 6
            );
        }

        const average = detections.length

            ? detections.reduce(
                (sum, item) => sum + item.score * 100,
                0
            ) / detections.length

            : null;

        // Return results to the website UI
        return {

            image: annotated.toDataURL(
                "image/jpeg",
                0.92
            ),

            image_width: width,
            image_height: height,

            counts,

            total: detections.length,

            species_counts: speciesCounts,
            growth_counts: growthCounts,

            unknown_count: unknownCount,
            conflict_count: conflictCount,

            identified_species: Object.keys(
                speciesCounts
            ).length,

            mode: precision
                ? "Precision"
                : "Fast",

            average_confidence: average === null

                ? null

                : Number(average.toFixed(2)),

            processing_ms: Number(
                (performance.now() - start).toFixed(2)
            ),

            detections: detections.map(item => ({

                class: item.class,

                type: item.type,

                species: item.species,

                scientific_name: item.scientific_name,

                growth_stage: item.growth_stage,

                growth_confidence: item.growth_confidence,

                status: item.status,

                color: item.color,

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