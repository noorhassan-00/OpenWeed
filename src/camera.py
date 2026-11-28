import cv2
from src.settings import load_config


class Camera:
    def __init__(self):
        config = load_config()["camera"]
        self.source = config["source"]
        self.capture = None

    def start(self):
        self.capture = cv2.VideoCapture(self.source)

        if not self.capture.isOpened():
            self.stop()
            raise RuntimeError("Unable to open camera")

    def read(self):
        if self.capture is None:
            raise RuntimeError("Camera is not started")

        return self.capture.read()

    def stop(self):
        if self.capture is not None:
            self.capture.release()
            self.capture = None
