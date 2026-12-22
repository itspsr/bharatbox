"""Prevent silent additions to the illustration and capture inventory."""
from pathlib import Path
import unittest
from PIL import Image

class Assets(unittest.TestCase):
    def test_inventory_and_credits(self):
        folder=Path('docs/site/assets')
        renders='home home-small board drive laptop phone usb photos vault reminders sheets study backup'.split()
        recordings='connect locker collaborate'.split()
        social=['social-'+s for s in ('en','hi','hinglish','night')]
        expected={name+'.webp' for name in renders+recordings}|{name+'.jpg' for name in social}|{n+ext for n in ('sheets','drive-setup','select-restore') for ext in ('.gif','.mp4')}
        expected |= {'show-qr.gif', 'bharatbox-docker.gif'}
        self.assertEqual(expected,{p.name for p in folder.iterdir()})
        license=Path('ASSETS_LICENSES.md').read_text()
        self.assertIn('AGPL',license)
        for path in folder.iterdir():
            self.assertIn(path.stem,license)
            if path.suffix in ('.mp4','.gif'):
                self.assertLess(path.stat().st_size,2000000)
            if path.suffix!='.mp4':
                with Image.open(path) as image:
                    if path.stem in social:
                        self.assertEqual(image.size,(1200,630))
                    image.verify()
