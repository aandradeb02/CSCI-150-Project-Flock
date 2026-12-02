import sys
from pathlib import Path

from django.utils import timezone
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .management.commands.process_image import backend_dir
from .models import AvailabilityRecord, ParkingLot


@api_view(['GET'])
def parking_lots(request):
    results = []

    for lot in ParkingLot.objects.all():
        latest = lot.availabilityrecord_set.order_by('-recorded_at').first()

        if latest is None:
            continue

        occupied = lot.total_spaces - latest.available_spaces

        percentage = (
            round(occupied * 100 / lot.total_spaces, 2)
            if lot.total_spaces > 0 else 0
        )

        results.append({
            'lot_id': lot.id,
            'lot_name': lot.name,
            'permit_type': lot.permit_type,
            'total_spaces': lot.total_spaces,
            'available_spaces': latest.available_spaces,
            'occupied_spaces': occupied,
            'occupancy_percentage': percentage,
            'available_percentage': round(100 - percentage, 2),
            'recorded_at': latest.recorded_at.isoformat(),
        })

    return Response(results)


@api_view(['POST'])
@authentication_classes([])
@permission_classes([AllowAny])
def upload_lot_image(request):
    """Admin upload: save the image, run processor_v2 on it, save the result for the map."""
    lot_code = str(request.data.get('lot', '')).strip().upper()   # map code, e.g. "P20"
    image = request.FILES.get('image')
    if not lot_code or image is None:
        return Response({'error': 'Pick a lot and an image.'}, status=400)

    # processor_v2.py lives in the backend folder, outside Django
    backend = backend_dir()
    if str(backend) not in sys.path:
        sys.path.insert(0, str(backend))
    from processor_v2 import count_lot, load_lot

    # Ryan's lot_directory.json calls staff lots "P30S"; the map calls them "P30"
    lot_key = lot_code if load_lot(lot_code) else f'{lot_code}S'
    lot_info = load_lot(lot_key)
    if lot_info is None:
        return Response({'error': f'{lot_code} has no rows mapped in lot_directory.json yet.'}, status=400)

    # Save the upload to backend/images/uploads/
    upload_dir = backend / 'images' / 'uploads'
    upload_dir.mkdir(parents=True, exist_ok=True)
    image_path = upload_dir / Path(image.name).name
    with open(image_path, 'wb') as f:
        for chunk in image.chunks():
            f.write(chunk)

    try:
        result = count_lot(image_path, lot_key)
    except ValueError as err:
        return Response({'error': str(err)}, status=400)

    # Save to the database under the map code so the map picks it up
    lot, _ = ParkingLot.objects.get_or_create(
        name=lot_code,
        defaults={'permit_type': lot_info.get('category', 'Student'),
                  'total_spaces': result['total_spaces']},
    )
    if lot.total_spaces != result['total_spaces']:
        lot.total_spaces = result['total_spaces']
        lot.save(update_fields=['total_spaces'])

    AvailabilityRecord.objects.create(
        parking_lot=lot,
        available_spaces=result['available'],
        recorded_at=timezone.now(),
    )
    return Response({**result, 'lot': lot_code})
