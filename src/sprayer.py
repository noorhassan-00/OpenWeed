import time
import yaml
from pathlib import Path

CONFIG_PATH = Path(__file__).resolve().parent.parent / "config.yaml"

with open(CONFIG_PATH, "r") as file:
    config = yaml.safe_load(file)


class Sprayer:
    def __init__(self):
        self.active = False
        self.armed = False
        self.start_time = None
        self.max_duration = float(
            config["sprayer"]["max_duration"]
        )

        if not 0 < self.max_duration <= 2:
            raise ValueError("Invalid spraying duration")

        if config["sprayer"]["mode"] != "simulation":
            raise ValueError("Only simulation mode is supported")

    def arm(self):
        self.armed = True
        print("[SYSTEM] Sprayer armed")

    def disarm(self):
        self.armed = False
        self.stop()
        print("[SYSTEM] Sprayer disarmed")

    def update(self, weed_in_zone, cotton_in_zone,
               other_in_zone=False):

        if self.active and self.start_time is not None:
            elapsed = time.monotonic() - self.start_time

            if elapsed >= self.max_duration:
                print("[SAFETY] Time limit reached")
                self.disarm()
                return False

        should_spray = (
            self.armed
            and weed_in_zone
            and not cotton_in_zone
            and not other_in_zone
        )

        if should_spray and not self.active:
            self.active = True
            self.start_time = time.monotonic()
            print("[SIMULATION] Sprayer ON")

        elif not should_spray and self.active:
            self.stop()

        return self.active

    def stop(self):
        self.active = False
        self.start_time = None
        print("[SIMULATION] Sprayer OFF")
