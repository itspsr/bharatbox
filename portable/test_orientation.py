import unittest
from PIL import Image, ImageDraw
from portable.preprocess import prepare

class Orientation(unittest.TestCase):
    def test_exif_rotation_before_deskew(self):
        source=Image.new('RGB',(120,60),'white')
        ImageDraw.Draw(source).rectangle((8,12,100,20),fill='black')
        reference=prepare(source)
        for tag,rotation in [(6,Image.Transpose.ROTATE_90),(8,Image.Transpose.ROTATE_270)]:
            rotated=source.transpose(rotation)
            rotated.getexif()[274]=tag
            fixed=prepare(rotated)
            self.assertEqual(fixed.size,reference.size)
            self.assertEqual(fixed.tobytes(),reference.tobytes())

    def test_small_card_upscale_keeps_bounds(self):
        for size,expected in [((540,180),(1080,360)),((1300,300),(2600,600)),((1301,200),(1301,200))]:
            self.assertEqual(prepare(Image.new('RGB',size,'white')).size,expected)
