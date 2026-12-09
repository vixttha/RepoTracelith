"""Ordinary Phase IV verification. Only fictional fixtures and public build outputs."""
import argparse
import base64
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import zipfile

def sha(data):
    return hashlib.sha256(data).hexdigest()

def emit(name, directory):
    files = []
    for p in sorted(directory.rglob("*")):
        if p.is_symlink():
            raise ValueError("Unexpected symlink in evidence")
        if p.is_file():
            data = p.read_bytes()
            files.append({"path":p.relative_to(directory).as_posix(),"sha256":sha(data),"base64":base64.b64encode(data).decode("ascii")})
    if not files:
        raise ValueError("Empty native evidence")
    raw = json.dumps({"files":files},sort_keys=True,separators=(",",":")).encode()
    packed = gzip.compress(raw,mtime=0)
    if gzip.decompress(packed) != raw or len(packed)>512*1024:
        raise ValueError("Evidence payload integrity or size limit")
    payload = base64.b64encode(packed).decode("ascii")
    chunks = [payload[i:i+3000] for i in range(0,len(payload),3000)]
    print("RT_ARCHIVE_HEADER "+json.dumps({"name":name,"encoding":"gzip+base64","sha256":sha(packed),"raw_sha256":sha(raw),"chunks":len(chunks),"files":len(files)},separators=(",",":")))
    for i, chunk in enumerate(chunks):
        print("RT_ARCHIVE_CHUNK "+name+" "+str(i)+" "+chunk)

def inspect_zip(path, expected, source, mode="candidate"):
    data = path.read_bytes()
    if sha(data) != expected.removeprefix("sha256:"):
        raise ValueError("Uploaded artifact digest mismatch")
    token = ("ghp_"+"Z"*36).encode()
    sentinel = "_".join(["RT","PRIVATE","CLOSURE","9F21"]).encode()
    prior = "_".join(["SYNTHETIC","PRIVATE","SENTINEL"]).encode()
    pattern = re.compile(rb"(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names = [n for n in z.namelist() if not n.endswith("/")]
        if len({n.lower() for n in names}) != len(names):
            raise ValueError("Artifact path collision")
        manifests = [n for n in names if n.endswith("/package-manifest.json") or n=="package-manifest.json"]
        if len(manifests)!=1:
            raise ValueError("Missing unique package manifest")
        prefix = manifests[0].removesuffix("package-manifest.json")
        m = json.loads(z.read(manifests[0]))
        status = "release_package" if mode == "release" else "development_candidate_not_release"
        authority = None if mode == "release" else False
        if m["source_commit"]!=source or m["adopter_data"] is not False or m.get("distribution_authorized", "missing") is not authority or m.get("status") != status or m.get("product_version") != "v0.0.1":
            raise ValueError("Package manifest mismatch")
        if mode == "release" and prefix:
            raise ValueError("Release package must contain only root package inventory")
        declared = {prefix+e["path"]:e["sha256"] for e in m["files"]+m["generated"]}
        if m.get("license_approval") is not True or m.get("license") != "PolyForm Strict 1.0.0" or prefix+"LICENSE" not in declared:
            raise ValueError("Selected license missing from package")
        if json.loads(z.read(prefix+"package.json")).get("license") != "SEE LICENSE IN LICENSE":
            raise ValueError("Package license reference mismatch")
        if set(n for n in names if n.startswith(prefix)) != set(declared)|{manifests[0]}:
            raise ValueError("Unexpected package file")
        for name, digest in declared.items():
            if sha(z.read(name)) != digest:
                raise ValueError("Manifest file hash mismatch")
        for name in names:
            body = z.read(name)
            if any(x in body for x in (token,sentinel,prior)) or pattern.search(body):
                raise ValueError("Credential pattern or private test sentinel in artifact")
            if not name.startswith(prefix) and not name.endswith(("/dist/repotracelith.html","/dist/synthetic-portfolio.json")) and name not in ("dist/repotracelith.html","dist/synthetic-portfolio.json"):
                raise ValueError("Unexpected non-package artifact file")
        print("RT_PACKAGE_RECEIPT "+json.dumps({"source":source,"sha256":sha(data),"files":len(names),"manifest_files":len(declared),"sentinel_scan":"pass","credential_pattern_scan":"pass","inventory_hashes":"pass","license":"PolyForm Strict 1.0.0","mode":mode},separators=(",",":")))

def bundle(directory, output, source):
    if output.exists():
        raise ValueError("Release ZIP already exists")
    with zipfile.ZipFile(output, "x", compression=zipfile.ZIP_DEFLATED) as z:
        for p in sorted(directory.rglob("*")):
            if p.is_symlink():
                raise ValueError("Unexpected package symlink")
            if p.is_file():
                info = zipfile.ZipInfo(p.relative_to(directory).as_posix(), (1980,1,1,0,0,0))
                info.compress_type = zipfile.ZIP_DEFLATED
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                z.writestr(info, p.read_bytes())
    digest = sha(output.read_bytes())
    inspect_zip(output, digest, source, "release")
    output.with_suffix(output.suffix+".sha256").write_text(digest+"  "+output.name+"\n",encoding="ascii")

def lydite(log, catalog, source, output):
    expected = "INSTALL AGENT DISCOVERY GROUP MAP PROFILE TRACK ADVICE MEMORY UI SYNC PRIVACY PORTABILITY EVIDENCE STACK".split()
    ids = [x+"-001" for x in expected]+["CLOSE-%03d"%i for i in range(1,7)]
    catalog_text = catalog.read_text()
    tests = log.read_text()
    for case in ids[:15]:
        if not re.search(r"^\| "+case+r" \|",catalog_text,re.M):
            raise ValueError("Missing original catalog case: "+case)
    for case in ids:
        if not re.search(r"^[✔✓]\s+"+case+r"\b",tests,re.M):
            raise ValueError("Missing actual passing test: "+case)
    summary = re.search(r"^ℹ tests (\d+)",tests,re.M)
    passed = re.search(r"^ℹ pass (\d+)",tests,re.M)
    failed = re.search(r"^ℹ fail (\d+)",tests,re.M)
    if not summary or not passed or not failed or summary[1]!=passed[1] or failed[1]!="0":
        raise ValueError("Regression totals invalid")
    receipt={"source":source,"catalog_sha256":sha(catalog.read_bytes()),"test_log_sha256":sha(log.read_bytes()),"catalog_cases":ids[:15],"closure_cases":ids[15:],"tests":int(summary[1]),"passed":int(passed[1]),"failed":0}
    output.mkdir(parents=True,exist_ok=True)
    (output/"receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("RT_LYDITE_RECEIPT "+json.dumps(receipt,separators=(",",":")))

def main():
    p=argparse.ArgumentParser()
    sub=p.add_subparsers(dest="mode",required=True)
    e=sub.add_parser("emit");e.add_argument("name");e.add_argument("directory",type=Path)
    z=sub.add_parser("zip");z.add_argument("path",type=Path);z.add_argument("digest");z.add_argument("source")
    z.add_argument("--mode",dest="package_mode",choices=["candidate","release"],default="candidate")
    b=sub.add_parser("bundle");b.add_argument("directory",type=Path);b.add_argument("output",type=Path);b.add_argument("source")
    l=sub.add_parser("lydite");l.add_argument("log",type=Path);l.add_argument("catalog",type=Path);l.add_argument("source");l.add_argument("output",type=Path)
    a=p.parse_args()
    if a.mode=="emit": emit(a.name,a.directory)
    elif a.mode=="zip": inspect_zip(a.path,a.digest,a.source,a.package_mode)
    elif a.mode=="bundle": bundle(a.directory,a.output,a.source)
    else: lydite(a.log,a.catalog,a.source,a.output)

if __name__=="__main__":main()
