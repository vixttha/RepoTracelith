"""Architecture contract structural checks; not runtime/adopter qualification."""
import json, os, re, unittest
from pathlib import Path
ROOT=Path(os.environ["REPO_CHECKPOINT"])
PROV=Path(os.environ["REPO_PROVENISTEM"])
VAULT=Path(__file__).resolve().parents[1]/"cases.md"
def load(name): return json.loads((ROOT/"architecture"/name).read_text(encoding="utf-8"))
class ArchitectureTests(unittest.TestCase):
    def setUp(self):
        self.a=load("contract.json")
        self.trace=load("traceability.json")
        self.doc=(ROOT/"architecture/ARCHITECTURE.md").read_text(encoding="utf-8")
    def test_baseline(self):
        self.assertEqual(self.a["version"],"v0.0.0.2")
        self.assertEqual(self.a["predecessor"],"ccfabc110a56d8ff94e514c9a53d2ee4ca26394a")
        self.assertEqual(set(self.a["components"]),{"agent","dashboard","github_memory"})
        self.assertEqual(self.a["status"],"architecture_candidate")
        self.assertFalse(self.a["release_asserted"])
        self.assertFalse(self.a["main_merge_authorized"])
    def test_traceability(self):
        records={p.stem:json.loads(p.read_text(encoding="utf-8")) for p in (PROV/"features/records").glob("FEAT-*.json")}
        expected={(fid,i+1):criterion for fid,f in records.items() for i,criterion in enumerate(f["acceptance_criteria"])}
        actual={(r["feature"],r["criterion_number"]):r["criterion"] for r in self.trace}
        self.assertEqual(len(records),15)
        self.assertEqual(len(actual),len(self.trace))
        self.assertEqual(actual,expected)
        rows={r.split("|")[1].strip():r for r in VAULT.read_text(encoding="utf-8").splitlines() if re.match(r"^\| [A-Z]+-\d{3} \|",r)}
        for r in self.trace:
            self.assertIn(r["section"],self.doc)
            self.assertIn(r["mechanism"],self.doc)
            self.assertIn(r["feature"],rows[r["future_case"]])
            self.assertEqual(r["behavior_status"],"not_executed")
        for f in records.values():
            self.assertEqual(f["implementation_status"],"not_planned")
            self.assertEqual(f["testing"]["status"],"untested")
    def test_authority(self):
        self.assertEqual(self.a["authorities"]["observed_facts"],"source_repository")
        self.assertEqual(self.a["authorities"]["owner_decisions"],"adopter")
        self.assertEqual(self.a["authorities"]["canonical_records"],"private_installation_branch")
        self.assertEqual(self.a["authorities"]["derived_views"],"read_only")
    def test_privacy(self):
        self.assertEqual(self.a["dashboard"]["initial_mode"],"browser_memory_snapshot")
        self.assertFalse(self.a["dashboard"]["network_after_load"])
        self.assertFalse(self.a["dashboard"]["persist_browser_data"])
        self.assertFalse(self.a["public_adopter_data"])
        self.assertEqual(self.a["external_repositories"],"read_only_default")
    def test_hosts(self):
        self.assertEqual(self.a["bnai_layers"],[1,2,3])
        self.assertEqual(len(set(self.a["operating_contract_responsibilities"])),8)
        self.assertEqual(self.a["agent_lane"],["Head","Worker","Validate","Internal Auditor","Head"])
        self.assertFalse(self.a["mandatory_cli"])
        self.assertFalse(self.a["mandatory_mcp"])
        self.assertTrue(all(x["status"]=="unqualified" for x in self.a["hosts"]))
    def test_decisions(self):
        ds=self.a["decisions"]
        self.assertTrue(all(d["status"]=="proposed" and len(d["alternatives"])>=2 for d in ds))
        self.assertEqual(len({d["id"] for d in ds}),len(ds))
        self.assertTrue({"license","host_authentication","dependency_pins","adapter_pilot","distribution_approval"}.issubset(self.a["open_decisions"]))
        self.assertFalse(self.a["owner_stack_approved"])
    def test_refresh(self):
        self.assertEqual(self.a["refresh"]["partial"],"preserve_last_good")
        self.assertEqual(self.a["refresh"]["missing"],"unknown_not_deleted")
        self.assertEqual(self.a["refresh"]["write"],"expected_revision_non_force_readback")
        self.assertEqual(self.a["refresh"]["ambiguous"],"reconcile_before_retry")
    def test_work_packages(self):
        packages={p["id"]:p for p in self.a["packages"]}
        self.assertEqual(set(x for p in packages.values() for x in p["features"]),{r["feature"] for r in self.trace})
        self.assertTrue(all(p["status"]=="proposed" for p in packages.values()))
        visiting=set();done=set()
        def visit(n):
            self.assertNotIn(n,visiting)
            if n in done:return
            visiting.add(n)
            for dep in packages[n]["depends_on"]:visit(dep)
            visiting.remove(n);done.add(n)
        for n in packages:visit(n)
if __name__=="__main__":unittest.main()
