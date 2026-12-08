"""Planning checkpoint assertions; not product behavior or live GitHub tests."""
import json
import os
import unittest
from pathlib import Path

ROOT = Path(os.environ["REPO_CHECKPOINT"])
CATALOG = Path(os.environ["REPO_PROVENISTEM"])
VAULT = Path(__file__).resolve().parents[1] / "cases.md"

class PlanningTests(unittest.TestCase):
    def setUp(self):
        self.plan = json.loads((ROOT / "planning/checkpoint.json").read_text(encoding="utf-8"))

    def test_version(self):
        self.assertEqual(self.plan["version"], "v0.0.0.1")
        self.assertEqual(self.plan["status"], "planning_candidate")
        self.assertFalse(self.plan["release_asserted"])

    def test_product(self):
        self.assertEqual(set(self.plan["components"]), {"agent", "dashboard", "github_memory"})
        self.assertEqual(self.plan["distribution"], "public_product_private_adopter")

    def test_authority(self):
        self.assertEqual(self.plan["external_repositories"], "read_only_default")
        self.assertFalse(self.plan["public_adopter_data"])
        self.assertFalse(self.plan["main_merge_authorized"])
        self.assertEqual(self.plan["agent_lane"], ["Head", "Worker", "Validate", "Internal Auditor", "Head"])

    def test_traceability(self):
        features = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (CATALOG / "features/records").glob("FEAT-*.json")}
        self.assertEqual(set(self.plan["feature_tests"]), set(features))
        self.assertEqual(len(features), 15)
        catalog = VAULT.read_text(encoding="utf-8")
        for fid, case in self.plan["feature_tests"].items():
            self.assertIn("| " + case + " |", catalog)
            self.assertIn(fid, catalog)
            self.assertEqual(features[fid]["implementation_status"], "not_planned")
            self.assertEqual(features[fid]["testing"]["status"], "untested")

    def test_stack(self):
        self.assertEqual(self.plan["stack_status"], "proposed")
        self.assertEqual(self.plan["canonical_memory"], "git_json_markdown")

if __name__ == "__main__":
    unittest.main()
