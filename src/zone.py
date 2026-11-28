from src.settings import load_config


class SprayZone:
    def __init__(self):
        self.config = load_config()["zone"]

    def get_bounds(self, width, height):
        return (
            int(width * self.config["x_min"]),
            int(height * self.config["y_min"]),
            int(width * self.config["x_max"]),
            int(height * self.config["y_max"])
        )

    def overlaps(self, box, bounds):
        x1, y1, x2, y2 = box
        zx1, zy1, zx2, zy2 = bounds

        return (
            x1 < zx2 and x2 > zx1
            and y1 < zy2 and y2 > zy1
        )
