import unittest
from unittest.mock import patch
from src.sprayer import Sprayer


class TestSprayer(unittest.TestCase):

    def setUp(self):
        self.sprayer = Sprayer()

    def test_disarmed_by_default(self):
        self.assertFalse(self.sprayer.armed)
        self.assertFalse(self.sprayer.active)

    def test_disarmed_blocks_spraying(self):
        self.assertFalse(self.sprayer.update(True, False))

    def test_no_weed(self):
        self.sprayer.arm()
        self.assertFalse(self.sprayer.update(False, False))

    def test_weed_only(self):
        self.sprayer.arm()
        self.assertTrue(self.sprayer.update(True, False))

    def test_cotton_protection(self):
        self.sprayer.arm()
        self.sprayer.update(True, False)
        self.assertFalse(self.sprayer.update(True, True))

    def test_other_object_protection(self):
        self.sprayer.arm()
        self.sprayer.update(True, False)
        self.assertFalse(
            self.sprayer.update(True, False, True)
        )

    def test_manual_disarm(self):
        self.sprayer.arm()
        self.sprayer.update(True, False)
        self.sprayer.disarm()

        self.assertFalse(self.sprayer.active)
        self.assertFalse(self.sprayer.armed)

    @patch("src.sprayer.time.monotonic")
    def test_safety_timeout(self, clock):
        clock.return_value = 100.0

        self.sprayer.arm()
        self.sprayer.update(True, False)

        clock.return_value = 103.0

        self.assertFalse(self.sprayer.update(True, False))
        self.assertFalse(self.sprayer.armed)

    def test_restart_prevention(self):
        self.sprayer.arm()
        self.sprayer.update(True, False)
        self.sprayer.disarm()

        self.assertFalse(self.sprayer.update(True, False))


if __name__ == "__main__":
    unittest.main()
