from src.detector import Detector
from src.camera import Camera
from src.zone import SprayZone
from src.sprayer import Sprayer
from src.interface import Interface


def main():
    detector = Detector()
    camera = Camera()
    zone = SprayZone()
    sprayer = Sprayer()
    interface = Interface()

    try:
        camera.start()

        while True:
            success, frame = camera.read()

            if not success:
                break

            height, width = frame.shape[:2]
            bounds = zone.get_bounds(width, height)

            results = detector.detect(frame)

            weed_in_zone = False
            cotton_in_zone = False
            other_in_zone = False

            for box in results.boxes:
                class_id = int(box.cls.item())
                coordinates = box.xyxy[0].tolist()

                if zone.overlaps(coordinates, bounds):
                    class_name = detector.get_classes()[class_id]

                    if class_name == "weed":
                        weed_in_zone = True
                    elif class_name == "cotton":
                        cotton_in_zone = True
                    else:
                        other_in_zone = True

            sprayer.update(
                weed_in_zone,
                cotton_in_zone,
                other_in_zone
            )

            interface.display(results, bounds, sprayer)

            key = interface.get_key()

            if key == ord("a"):
                sprayer.arm()
            elif key == ord("s"):
                sprayer.disarm()
            elif key == ord("q"):
                break

    finally:
        sprayer.disarm()
        camera.stop()
        interface.close()


if __name__ == "__main__":
    main()
