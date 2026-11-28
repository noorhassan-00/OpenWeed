from pathlib import Path
import yaml

BASE_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = BASE_DIR / "config.yaml"


def validate_config(config):
    confidence = config["model"]["confidence"]

    if not 0 < confidence <= 1:
        raise ValueError("Confidence must be between 0 and 1")

    if config["model"]["image_size"] <= 0:
        raise ValueError("Invalid image size")

    duration = config["sprayer"]["max_duration"]

    if not 0 < duration <= 2:
        raise ValueError("Spraying duration must be within 2 seconds")

    if config["sprayer"]["mode"] != "simulation":
        raise ValueError("Only simulation mode is supported")

    zone = config["zone"]

    if not 0 <= zone["x_min"] < zone["x_max"] <= 1:
        raise ValueError("Invalid horizontal zone boundaries")

    if not 0 <= zone["y_min"] < zone["y_max"] <= 1:
        raise ValueError("Invalid vertical zone boundaries")


def load_config():
    with open(CONFIG_PATH, "r") as file:
        config = yaml.safe_load(file)

    validate_config(config)

    return config
