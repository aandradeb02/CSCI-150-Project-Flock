from datetime import timedelta
from django.test import TestCase
from django.utils import timezone
from .models import ParkingLot, AvailabilityRecord


class ParkingTests(TestCase):

    def setUp(self):
        self.lot = ParkingLot.objects.create(
            name="TEST",
            permit_type="student",
            total_spaces=100
        )

    #test parking lot creation and retrieval
    def test_create_parking_lot(self):
        lot = ParkingLot.objects.get(name="TEST")

        self.assertEqual(lot.total_spaces, 100)
        self.assertEqual(lot.permit_type, "student")

    #test relationship between the two tables
    def test_create_availability_record(self):
        record = AvailabilityRecord.objects.create(
            parking_lot=self.lot,
            available_spaces=40,
            recorded_at=timezone.now()
        )

        self.assertEqual(record.parking_lot, self.lot)
        self.assertEqual(record.available_spaces, 40)

    #test retrieval of the most recent record
    def test_latest_availability(self):
        now = timezone.now()

        AvailabilityRecord.objects.create(
            parking_lot=self.lot,
            available_spaces=60,
            recorded_at=now - timedelta(minutes=5)
        )

        AvailabilityRecord.objects.create(
            parking_lot=self.lot,
            available_spaces=40,
            recorded_at=now
        )

        response = self.client.get("/api/lots/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["available_spaces"], 40)

    #test occupancy calculations
    def test_occupancy_calculation(self):
        AvailabilityRecord.objects.create(
            parking_lot=self.lot,
            available_spaces=25,
            recorded_at=timezone.now()
        )

        response = self.client.get("/api/lots/")
        data = response.json()[0]

        self.assertEqual(data["occupied_spaces"], 75)
        self.assertEqual(data["occupancy_percentage"], 75.0)
        self.assertEqual(data["available_percentage"], 25.0)

    #test parking lot API response
    def test_parking_api(self):
        AvailabilityRecord.objects.create(
            parking_lot=self.lot,
            available_spaces=40,
            recorded_at=timezone.now()
        )

        response = self.client.get("/api/lots/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()[0]["lot_name"], "TEST")
        self.assertEqual(response.json()[0]["total_spaces"], 100)
