"""Product photo processing: orient, resize and convert uploads to WebP (full size + thumbnail)."""
from io import BytesIO
from pathlib import PurePosixPath

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

FULL_SIZE = 1600
THUMB_SIZE = 600


def _webp(img: Image.Image, max_side: int, quality: int) -> bytes:
    copy = img.copy()
    copy.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    out = BytesIO()
    copy.save(out, 'WEBP', quality=quality, method=6)
    return out.getvalue()


def process(uploaded) -> tuple[ContentFile, ContentFile, tuple[int, int]]:
    """Return (full image, thumbnail, (width, height)) as WebP files ready to store."""
    uploaded.seek(0)
    with Image.open(uploaded) as img:
        img = ImageOps.exif_transpose(img)  # phone photos come rotated via EXIF
        if img.mode in ('P', 'LA') or (img.mode == 'RGBA' and not img.getextrema()[3][0] < 255):
            img = img.convert('RGBA')
        if img.mode not in ('RGB', 'RGBA'):
            img = img.convert('RGB')
        full = _webp(img, FULL_SIZE, 84)
        thumb = _webp(img, THUMB_SIZE, 80)
        size = Image.open(BytesIO(full)).size
    stem = PurePosixPath(getattr(uploaded, 'name', 'photo')).stem[:40] or 'photo'
    return ContentFile(full, name=f'{stem}.webp'), ContentFile(thumb, name=f'{stem}-thumb.webp'), size
