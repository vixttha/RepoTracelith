"""Narrow Python normalization pilot, not a second product adapter."""
import json, re, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parent
def normalize(r):
    if type(r.get("id")) is not int or not 0<r["id"]<=9007199254740991:return None
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+",r["full_name"]):return None
    if type(r["archived"]) is not bool or r["visibility"] not in ("public","private","internal"):return None
    if r["description"] is not None and not isinstance(r["description"],str):return None
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]{0,199}",r["default_branch"]):return None
    return {"id":"github.com:"+str(r["id"]),"name":r["full_name"],"archived":r["archived"],"visibility":r["visibility"],"description":r["description"],"default_branch":r["default_branch"]}
rows=json.loads((ROOT/"adapter-fixtures.json").read_text())
expected=[normalize(r) for r in rows]
actual=json.loads(subprocess.check_output(["node",str(ROOT/"adapter-pilot.ts")],text=True))
assert actual==expected and actual[0] is not None and actual[2:] == [None,None]
print("DISC-015 PASS: 4 normalization fixtures; not performance or full adapter equivalence")
