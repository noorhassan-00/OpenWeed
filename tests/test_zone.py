import unittest
from src.zone import SprayZone


class TestSprayZone(unittest.TestCase):

    def setUp(self):
        self.zone = SprayZone()
        self.bounds = self.zone.get_bounds(1000, 1000)

    def test_zone_bounds(self):
        self.assertEqual(
            self.bounds, (350, 350, 650, 650)
        )

    def test_object_inside(self):
        self.assertTrue(
            self.zone.overlaps(
                (400, 400, 500, 500), self.bounds
            )
        )

    def test_object_outside(self):
        self.assertFalse(
            self.zone.overlaps(
                (10, 10, 100, 100), self.bounds
            )
        )

    def test_partial_overlap(self):
        self.assertTrue(
            self.zone.overlaps(
                (300, 300, 400, 400), self.bounds
            )
        )

    def test_boundary_contact(self):
        self.assertFalse(
            self.zone.overlaps(
                (100, 100, 350, 350), self.bounds
            )
        )


if __name__ == "__main__":
    unittest.main()
