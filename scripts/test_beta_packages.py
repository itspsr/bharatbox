import json
import tempfile
import unittest
from pathlib import Path
from scripts.beta_packages import inventory, NAMES, TAG, PUBLISHED_TAG, names_for


class Beta(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        for name in NAMES:
            (self.root / name).write_text(name)

    def test_version(self):
        for where in ("package.json", "portable/package.json", "package-lock.json", "portable/package-lock.json"):
            self.assertEqual("v" + json.loads(Path(where).read_text())["version"], TAG)
        # Android beta.4 is ahead of the desktop development-beta tag.
        self.assertIn("version: 3.1.0-beta.4+25", Path("mobile/pubspec.yaml").read_text())

    def test_published_downloads_are_separate(self):
        config = json.loads(Path("docs/site/release-config.json").read_text())
        self.assertEqual(config["tag"], PUBLISHED_TAG)
        self.assertNotEqual(TAG, PUBLISHED_TAG)
        self.assertNotEqual(NAMES, names_for(PUBLISHED_TAG))

    def test_roundtrip_and_damage(self):
        inventory(self.root, True)
        inventory(self.root)
        (self.root / "sbom.json").write_bytes(b"modified")
        with self.assertRaises(ValueError):
            inventory(self.root)

    def test_extra_empty_and_missing(self):
        p = self.root / "sbom.json"
        for mutation in (lambda: p.write_bytes(b""), p.unlink, lambda: (self.root / "extra").touch()):
            mutation()
            with self.assertRaises(ValueError):
                inventory(self.root, True)
            p.write_text("sample")
