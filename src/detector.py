from ultralytics import YOLO
from src.settings import load_config, BASE_DIR


class Detector:
    def __init__(self):
        config = load_config()["model"]

        self.confidence = config["confidence"]
        self.image_size = config["image_size"]
        self.device = config["device"]

        model_path = BASE_DIR / config["path"]
        self.model = YOLO(str(model_path))

    def detect(self, frame):
        results = self.model.predict(
            frame,
            conf=self.confidence,
            imgsz=self.image_size,
            device=self.device,
            verbose=False
        )

        return results[0]

    def get_classes(self):
        return self.model.names
