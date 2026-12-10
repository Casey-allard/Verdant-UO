"""Exercise recovery cases that do not require a running browser or signaling."""

import copy
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'ops'))
from steward import Archive

PIN = 'sha256:' + 'a' * 64


class TestRecovery(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.store = Archive(self.directory.name)
        self.first = {'v': 1, 'steward': PIN, 'world': {'record': 1}, 'chronicle': {}, 'revision': 1}
        self.store.commit(self.first)
        self.reopen = lambda: Archive(self.directory.name)

    def test_partial_and_damaged_recovery(self):
        a, b = self.store.paths
        stale = a.read_bytes()
        second = {**self.first, 'revision': 2}
        self.store.commit(second)
        a.write_bytes(stale)
        self.assertEqual(self.reopen().load(PIN), second)
        a.write_text('truncated')
        self.assertEqual(self.reopen().load(PIN), second)
        b.write_text('truncated')
        with self.assertRaisesRegex(ValueError, 'Both realm archives'):
            self.reopen()

    def test_conflicting_or_wrong_identity(self):
        with self.assertRaisesRegex(ValueError, 'browser profile'):
            self.store.load('sha256:' + 'b' * 64)
        a, b = self.store.paths
        original = a.read_bytes()
        with tempfile.TemporaryDirectory() as elsewhere:
            other = Archive(elsewhere)
            alternate = copy.deepcopy(self.first)
            alternate['world']['record'] = 99
            other.commit(alternate)
            b.write_bytes(other.paths[0].read_bytes())
            with self.assertRaisesRegex(ValueError, 'same revision'):
                self.reopen()
            b.write_bytes(original)
        with self.assertRaisesRegex(ValueError, 'Out-of-order'):
            self.store.commit(self.first)
        with self.assertRaisesRegex(ValueError, 'Malformed'):
            self.store.commit({**self.first, 'revision': True})


if __name__ == '__main__':
    unittest.main()
