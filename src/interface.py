import cv2


class Interface:
    def __init__(self):
        self.window_name = "OpenWeed"

    def display(self, results, bounds, sprayer):
        frame = results.plot()
        height, width = frame.shape[:2]

        x1, y1, x2, y2 = bounds

        # Draw spraying zone
        cv2.rectangle(
            frame, (x1, y1), (x2, y2),
            (0, 255, 255), 2
        )

        # Sprayer status
        status = "ON" if sprayer.active else "OFF"
        color = (0, 0, 255) if sprayer.active else (0, 255, 0)

        cv2.putText(
            frame,
            "SIMULATION: SPRAYER " + status,
            (20, 35),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7, color, 2
        )

        # System status
        armed = "ARMED" if sprayer.armed else "DISARMED"

        cv2.putText(
            frame,
            "SYSTEM: " + armed,
            (20, 65),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7, (255, 255, 255), 2
        )

        # Keyboard instructions
        cv2.putText(
            frame,
            "A: Arm | S: Disarm | Q: Quit",
            (20, height - 20),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6, (255, 255, 255), 2
        )

        cv2.imshow(self.window_name, frame)

    def get_key(self):
        return cv2.waitKey(1) & 0xFF

    def close(self):
        cv2.destroyAllWindows()
