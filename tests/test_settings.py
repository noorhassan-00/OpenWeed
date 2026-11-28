import unittest
from src.settings import load_config, validate_config


class TestSettings(unittest.TestCase):

    def setUp(self):
        self.config = load_config()

    def test_valid_config(self):
        validate_config(self.config)

    def test_invalid_confidence(self):
        self.config["model"]["confidence"] = 1.5

        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_invalid_image_size(self):
        self.config["model"]["image_size"] = 0

        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_invalid_duration(self):
        self.config["sprayer"]["max_duration"] = 5

        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_invalid_mode(self):
        self.config["sprayer"]["mode"] = "hardware"

        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_invalid_horizontal_zone(self):
        self.config["zone"]["x_min"] = 0.9
        self.config["zone"]["x_max"] = 0.2

        with self.assertRaises(ValueError):
            validate_config(self.config)

    def test_invalid_vertical_zone(self):
        self.config["zone"]["y_max"] = 1.5

        with self.assertRaises(ValueError):
            validate_config(self.config)


if __name__ == "__main__":
    unittest.main()
