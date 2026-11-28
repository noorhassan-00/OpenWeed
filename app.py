import cv2
import yaml
from pathlib import Path
from ultralytics import YOLO
from src.sprayer import Sprayer

BASE_DIR = Path(__file__).resolve().parent

with open(BASE_DIR / "config.yaml", "r") as file:
    config = yaml.safe_load(file)

model = YOLO(str(BASE_DIR / config["model"]["path"]))
sprayer = Sprayer()

camera = cv2.VideoCapture(config["camera"]["source"])

if not camera.isOpened():
    raise RuntimeError("Unable to open camera")

try:
    while True:
        success, frame = camera.read()

        if not success:
            break

        height, width = frame.shape[:2]

        zx1 = int(width * config["zone"]["x_min"])
        zy1 = int(height * config["zone"]["y_min"])
        zx2 = int(width * config["zone"]["x_max"])
        zy2 = int(height * config["zone"]["y_max"])

        results = model.predict(
            frame,
            conf=config["model"]["confidence"],
            imgsz=config["model"]["image_size"],
            device=config["model"]["device"],
            verbose=False
        )

        weed_in_zone = False
        cotton_in_zone = False
        other_in_zone = False

        for box in results[0].boxes:
            class_id = int(box.cls.item())
            x1, y1, x2, y2 = box.xyxy[0].tolist()

            in_zone = (
                x1 < zx2 and x2 > zx1
                and y1 < zy2 and y2 > zy1
            )

            if in_zone:
                if class_id == 2:
                    weed_in_zone = True
                elif class_id == 0:
                    cotton_in_zone = True
                else:
                    other_in_zone = True

        active = sprayer.update(
            weed_in_zone,
            cotton_in_zone,
            other_in_zone
        )

        annotated = results[0].plot()

        cv2.rectangle(
            annotated,
            (zx1, zy1),
            (zx2, zy2),
            (0, 255, 255),
            2
        )

        status = "SPRAYER ON" if active else "SPRAYER OFF"
        color = (0, 0, 255) if active else (0, 255, 0)

        armed_status = "ARMED" if sprayer.armed else "DISARMED"

        cv2.putText(
            annotated,
            "SIMULATION: " + status,
            (20, 35),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7, color, 2
        )

        cv2.putText(
            annotated,
            "SYSTEM: " + armed_status,
            (20, 65),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7, (255, 255, 255), 2
        )

        cv2.putText(
            annotated,
            "A: Arm | S: Disarm | Q: Quit",
            (20, height - 20),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6, (255, 255, 255), 2
        )

        cv2.imshow("OpenWeed", annotated)

        key = cv2.waitKey(1) & 0xFF

        if key == ord("a"):
            sprayer.arm()

        elif key == ord("s"):
            sprayer.disarm()

        elif key == ord("q"):
            break

finally:
    sprayer.disarm()
    camera.release()
    cv2.destroyAllWindows()
