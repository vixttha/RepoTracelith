"""Internal observation, workspace and lifecycle metadata publisher for an explicitly authorized bare Git store.

No network, live GitHub write, force-push or native lifecycle ref operation.
An approval reference records a caller claim; it does not authenticate authority.
"""
from pathlib import Path
import os
import subprocess
import tempfile
import arch_core as core

REF = "refs/heads/A.R.C.H"
VIEW_PATHS = frozenset(("views/branch-index.json", "views/workspace-index.json",
                        "views/REPOSITORY-OVERVIEW.md", "views/WORKSPACE.md"))

def load_tree(files):
    core.require(isinstance(files, dict) and all(isinstance(p, str) and isinstance(v, str) for p, v in files.items()), "invalid tree")
    core.require(core.PACKAGE_PATHS <= set(files), "package incomplete")
    core.require(core.git_blob_sha(files["LICENSE"]) == core.LICENSE_BLOB, "license mismatch")
    core.require(all(files[p] == v for p, v in core.schema_documents().items()), "schema mismatch")
    for name in ("arch_core.py", "arch_storage.py"):
        core.require(files["tools/" + name] == Path(__file__).with_name(name).read_text(encoding="utf-8"), "running source differs from installed source")
    state = {}
    for path, content in files.items():
        if path in core.PACKAGE_PATHS or path in VIEW_PATHS:
            continue
        core.schema_name(path)
        state[path] = core.strict_json(content)
    core.validate(state)
    return state

class BareGitStore:
    """Explicit bare SHA-1 repository only. No worktree or remote mutation."""
    def __init__(self, directory):
        self.directory = Path(directory).resolve(strict=True)
        core.require(self.git("rev-parse", "--is-bare-repository").strip() == b"true", "bare repository required")
        core.require(self.git("rev-parse", "--show-object-format").strip() == b"sha1", "SHA-1 repository required")
        core.require(Path(os.fsdecode(self.git("rev-parse", "--absolute-git-dir").strip())).resolve() == self.directory, "repository path mismatch")

    def git(self, *args, data=None, index=None):
        env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_NO_REPLACE_OBJECTS="1",
                   GIT_AUTHOR_NAME="A.R.C.H", GIT_AUTHOR_EMAIL="arch@example.invalid",
                   GIT_COMMITTER_NAME="A.R.C.H", GIT_COMMITTER_EMAIL="arch@example.invalid")
        if index is not None:
            env["GIT_INDEX_FILE"] = str(index)
        result = subprocess.run(["git", "--git-dir=" + str(self.directory), "-c", "core.hooksPath=" + os.devnull, *args],
                                input=data, capture_output=True, env=env, check=True)
        return result.stdout

    def reject_symbolic_canonical(self):
        try:
            self.git("symbolic-ref", "--quiet", REF)
        except subprocess.CalledProcessError as error:
            core.require(error.returncode == 1, "canonical ref identity unavailable")
            return
        raise ValueError("canonical ref must not be symbolic")

    def head(self):
        self.reject_symbolic_canonical()
        return self.git("show-ref", "--verify", "--hash", REF).decode("ascii").strip()

    def default_ref(self):
        return self.git("symbolic-ref", "HEAD").decode("utf-8").strip()

    def tree(self, commit):
        core.require(core.sha(commit), "invalid commit")
        result = {}
        for item in self.git("ls-tree", "-r", "-z", "--full-tree", commit).split(b"\0"):
            if not item:
                continue
            meta, name = item.split(b"\t", 1)
            mode, kind, blob = meta.decode("ascii").split()
            path = name.decode("utf-8")
            core.require(mode == "100644" and kind == "blob" and core.sha(blob) and path not in result, "unsupported tree entry")
            result[path] = self.git("cat-file", "blob", blob).decode("utf-8")
        return result

    def create(self, files, expected_head):
        core.require(core.sha(expected_head), "expected head required")
        with tempfile.TemporaryDirectory() as directory:
            index = Path(directory) / "index"
            for name, content in sorted(files.items()):
                blob = self.git("hash-object", "-w", "--stdin", data=content.encode("utf-8")).decode("ascii").strip()
                self.git("update-index", "--add", "--cacheinfo", "100644", blob, name, index=index)
            tree = self.git("write-tree", index=index).decode("ascii").strip()
        commit = self.git("commit-tree", tree, "-p", expected_head, "-m", "A.R.C.H observation refresh").decode("ascii").strip()
        core.require(self.git("rev-list", "--parents", "-n", "1", commit).decode("ascii").split() == [commit, expected_head], "unexpected ancestry")
        return commit

    def compare_and_swap(self, expected_head, candidate):
        core.require(core.sha(expected_head) and core.sha(candidate), "invalid revision")
        core.require(self.git("rev-list", "--parents", "-n", "1", candidate).decode("ascii").split() == [candidate, expected_head], "nonlinear candidate rejected")
        # Atomic old-value comparison in Git, not a precheck followed by unconditional write.
        self.reject_symbolic_canonical()
        self.git("update-ref", "--no-deref", REF, candidate, expected_head)

def refresh_observation(store, *, expected_head, provider_id, repository, snapshot,
                        recorded_at, authorization):
    core.require(isinstance(store, BareGitStore), "unsupported store")
    core.require(isinstance(authorization, str) and bool(authorization.strip()), "explicit authorization reference required")
    core.require(core.sha(expected_head) and store.head() == expected_head, "stale canonical head")
    original = store.tree(expected_head)
    state = load_tree(original)
    manifest = state["manifest.json"]
    core.require(store.default_ref() == "refs/heads/" + manifest["default_branch"], "default ref binding mismatch")
    core.require(type(provider_id) is int and provider_id == manifest["provider_id"] and repository == manifest["repository"], "repository identity mismatch")
    updated = core.prepare_observation(state, snapshot, provider_id, expected_head, recorded_at)
    for path, record in state.items():
        if not path.startswith("branches/records/"):
            core.require(updated.get(path) == record, "immutable state changed")
    files = {**{p: original[p] for p in core.PACKAGE_PATHS},
             **core.prepare_files(updated, expected_head, recorded_at)}
    # Retain exact bytes for all unchanged canonical records, including history.
    for path, record in state.items():
        if updated.get(path) == record:
            files[path] = original[path]
    load_tree(files)
    candidate = store.create(files, expected_head)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    try:
        store.compare_and_swap(expected_head, candidate)
    except subprocess.CalledProcessError as error:
        raise ValueError("publication rejected; read back and reconcile") from error
    core.require(store.head() == candidate and store.tree(candidate) == files, "publication outcome unresolved")
    return {"status": "verified", "repository": repository, "provider_id": provider_id,
            "previous_head": expected_head, "candidate": candidate, "authorization": authorization}


def publish_workspace_decision(store, **decision):
    """Publish one independently authorized, append-only workspace decision.

    The caller establishes actual authority and evidence authenticity. The Git
    old-value comparison protects the pinned canonical revision, not remote
    branch state or the authenticity of a supplied approval reference.
    """
    core.require(isinstance(store, BareGitStore), "unsupported store")
    expected_head = decision.get("expected_head")
    core.require(core.sha(expected_head) and store.head() == expected_head, "stale canonical head")
    original = store.tree(expected_head)
    state = load_tree(original)
    manifest = state["manifest.json"]
    core.require(store.default_ref() == "refs/heads/" + manifest["default_branch"], "default ref binding mismatch")
    updated = core.prepare_workspace_decision(state, **decision)
    additions = set(updated) - set(state)
    core.require(all(updated.get(p) == record for p, record in state.items()), "workspace decision changed existing canonical records")
    core.require(sum(p.startswith("workspace/memberships/") for p in additions) == 1 and
                 all(p.startswith(("workspace/memberships/", "workspace/scopes/")) for p in additions), "unexpected decision changes")
    files = {**{p: original[p] for p in core.PACKAGE_PATHS},
             **core.prepare_files(updated, expected_head, decision["recorded_at"])}
    for path in state:
        files[path] = original[path]
    load_tree(files)
    candidate = store.create(files, expected_head)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    try:
        store.compare_and_swap(expected_head, candidate)
    except subprocess.CalledProcessError as error:
        raise ValueError("publication rejected; read back and reconcile") from error
    core.require(store.head() == candidate and store.tree(candidate) == files, "publication outcome unresolved")
    return {"status": "verified", "previous_head": expected_head, "candidate": candidate,
            "membership_path": next(p for p in additions if p.startswith("workspace/memberships/")),
            "authorization": decision["authorization"]}


def _lifecycle_ref_readback(store, name, tip, tree):
    core.branch_name(name)
    ref = "refs/heads/" + name
    try:
        store.git("symbolic-ref", "--quiet", ref)
    except subprocess.CalledProcessError as error:
        core.require(error.returncode == 1, "target ref identity unavailable")
    else:
        raise ValueError("target ref must not be symbolic")
    core.require(store.git("show-ref", "--verify", "--hash", ref).decode("ascii").strip() == tip,
                 "target tip changed")
    core.require(store.git("rev-parse", tip + "^{tree}").decode("ascii").strip() == tree,
                 "target tree mismatch")

def _publish_lifecycle_transaction(store, expected, candidate, name, tip):
    """Lock/verify the project ref and compare-and-swap only the canonical ref."""
    core.branch_name(name)
    ref = "refs/heads/" + name
    core.require(ref != REF and core.sha(expected) and core.sha(candidate) and core.sha(tip), "invalid transaction target")
    core.require(store.git("rev-list", "--parents", "-n", "1", candidate).decode("ascii").split() == [candidate, expected], "nonlinear candidate rejected")
    store.reject_symbolic_canonical()
    # Ref names cannot contain whitespace or control characters after branch_name.
    commands = ("start\noption no-deref\nverify " + ref + " " + tip +
                "\noption no-deref\nupdate " + REF + " " + candidate + " " + expected +
                "\nprepare\ncommit\n")
    store.git("update-ref", "--stdin", data=commands.encode("utf-8"))

def publish_lifecycle_decision(store, **decision):
    """Record one independently authorized lifecycle decision in an isolated bare Git store.

    No project ref is changed. Readback is required, and a concurrent project
    ref change makes the outcome unresolved rather than authorizing a retry.
    """
    core.require(isinstance(store, BareGitStore), "unsupported store")
    expected = decision.get("expected_head")
    core.require(core.sha(expected) and store.head() == expected, "stale canonical head")
    original = store.tree(expected)
    state = load_tree(original)
    manifest = state["manifest.json"]
    core.require(store.default_ref() == "refs/heads/" + manifest["default_branch"], "default ref binding mismatch")
    bid = decision.get("branch_id")
    core.require(core.ident(bid, "br"), "invalid branch ID")
    path = "branches/records/" + bid + ".json"
    core.require(path in state, "unknown branch")
    record = state[path]
    tip, tree = decision.get("expected_tip"), decision.get("expected_tree")
    core.require(core.sha(tip) and core.sha(tree), "invalid target revisions")
    # System branch metadata changes would move its own tip during publication.
    core.require(not record["system_branch"], "canonical system branch excluded from lifecycle publisher")
    _lifecycle_ref_readback(store, record["name"], tip, tree)
    updated = core.prepare_lifecycle_decision(state, **decision)
    additions = set(updated) - set(state)
    core.require(all(updated.get(p) == v for p,v in state.items() if p != path),
                 "unexpected canonical changes")
    core.require(all(updated[path][k] == v for k,v in record.items() if k not in core.CLASSIFICATION_FIELDS),
                 "observed branch facts changed")
    core.require(sum(p.startswith("history/events/") for p in additions) == 1
                 and sum(p.startswith("workspace/memberships/") for p in additions) == (1 if decision["kind"] == "retirement" else 0)
                 and all(p.startswith(("history/events/", "workspace/memberships/")) for p in additions),
                 "unexpected lifecycle additions")
    files = {**{p: original[p] for p in core.PACKAGE_PATHS},
             **core.prepare_files(updated, expected, decision["recorded_at"])}
    for p, v in state.items():
        if updated[p] == v:
            files[p] = original[p]
    load_tree(files)
    candidate = store.create(files, expected)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    _lifecycle_ref_readback(store, record["name"], tip, tree)
    try:
        _publish_lifecycle_transaction(store, expected, candidate, record["name"], tip)
    except subprocess.CalledProcessError as error:
        raise ValueError("publication rejected; read back and reconcile") from error
    core.require(store.head() == candidate and store.tree(candidate) == files, "publication outcome unresolved")
    try:
        _lifecycle_ref_readback(store, record["name"], tip, tree)
    except (ValueError, subprocess.CalledProcessError) as error:
        raise ValueError("publication outcome unresolved: target changed; reconcile without retry") from error
    return {"status": "verified", "previous_head": expected, "candidate": candidate,
            "event_path": next(p for p in additions if p.startswith("history/events/")),
            "preserved_tip": tip, "preserved_tree": tree, "authorization": decision["authorization"]}


def publish_report_record(store, *, review=False, **request):
    """Publish a proposal or review only, with external exact-request verification."""
    core.require(type(review) is bool and isinstance(store, BareGitStore), "invalid report store")
    expected = request.get("expected_head")
    core.require(core.sha(expected) and store.head() == expected, "stale canonical head")
    original = store.tree(expected)
    state = load_tree(original)
    core.require(store.default_ref() == "refs/heads/" + state["manifest.json"]["default_branch"], "default ref binding mismatch")
    prepare = core.prepare_report_review if review else core.prepare_report
    updated = prepare(state, **request)
    additions = set(updated) - set(state)
    core.require(len(additions) == 1 and all(p.startswith("reports/proposals/") for p in additions)
                 and all(updated.get(p) == v for p,v in state.items()), "report changed canonical facts")
    files = {**{p: original[p] for p in core.PACKAGE_PATHS},
             **core.prepare_files(updated, expected, request["recorded_at"])}
    for p in state:
        files[p] = original[p]
    load_tree(files)
    candidate = store.create(files, expected)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    try:
        store.compare_and_swap(expected, candidate)
    except subprocess.CalledProcessError as error:
        raise ValueError("publication rejected; reconcile without retry") from error
    core.require(store.head() == candidate and store.tree(candidate) == files, "publication outcome unresolved")
    return {"status": "verified", "candidate": candidate, "previous_head": expected,
            "report_path": next(iter(additions))}

def collect_git_dependencies(store, state, *, source_head, branch_id, comparison_head, recorded_at,
                             max_files=500, max_bytes=262144, max_matches=1000):
    """Inspect one pinned tree and commit comparison, never execute repository files."""
    core.require(isinstance(store, BareGitStore) and core.sha(comparison_head), "invalid Git comparison")
    core.require(all(type(n) is int and 0 < n <= bound for n,bound in
                     ((max_files, 10000), (max_bytes, 1048576), (max_matches, 10000))), "invalid scan bounds")
    core.require(store.head() == source_head, "canonical revision drift")
    # Bind the supplied state to the actual pinned tree, not arbitrary input.
    core.require(core.json_text(load_tree(store.tree(source_head))) == core.json_text(state), "canonical input mismatch")
    row = core.inspect_library_record(state, source_head, recorded_at, branch_id)
    m = state["manifest.json"]
    matches, limitations = [], []
    try:
        count = int(store.git("rev-list", "--count", comparison_head + ".." + row["tip"]).decode().strip())
    except (subprocess.CalledProcessError, ValueError):
        count = None
        limitations.append("commit comparison unavailable")
    def category(path):
        lower = path.lower()
        if lower.startswith(".github/workflows/"):
            return "workflow_automation"
        if lower.startswith(("deploy/", "deployment/", "infra/")) or lower.endswith(("dockerfile", "docker-compose.yml")):
            return "deployment"
        if lower.startswith("scripts/") or lower.endswith((".sh", ".ps1", ".py", ".js", ".ts")):
            return "scripts"
        if lower.endswith((".yaml", ".yml", ".json", ".toml", ".ini", ".cfg")):
            return "configuration"
        if lower.startswith("docs/") or lower.endswith((".md", ".rst", ".txt")):
            return "documentation"
        return None
    try:
        items = store.git("ls-tree", "-r", "-z", "--full-tree", comparison_head).split(b"\0")
    except subprocess.CalledProcessError:
        items = []
        limitations.append("comparison tree unavailable")
    scanned = 0
    for item in items:
        if not item:
            continue
        meta, raw = item.split(b"\t", 1)
        mode, kind, blob = meta.decode("ascii").split()
        path = raw.decode("utf-8", errors="replace")
        group = category(path)
        if group is None:
            continue
        if scanned >= max_files or len(matches) >= max_matches:
            limitations.append("scan bound reached")
            break
        scanned += 1
        if kind != "blob" or mode not in ("100644", "100755"):
            limitations.append("unsupported source entry")
            continue
        try:
            size = int(store.git("cat-file", "-s", blob).decode().strip())
            if size > max_bytes:
                limitations.append("source size bound reached")
                continue
            text = store.git("cat-file", "blob", blob).decode("utf-8")
        except (subprocess.CalledProcessError, UnicodeError, ValueError):
            limitations.append("source unreadable")
            continue
        for number, line in enumerate(text.splitlines(), 1):
            if row["name"] in line:
                matches.append({"category": group, "path": path, "line": number})
                if len(matches) >= max_matches:
                    limitations.append("match bound reached")
                    break
    return {"provider_id": m["provider_id"], "repository": m["repository"], "source_head": source_head,
            "tip": row["tip"], "comparison_head": comparison_head, "recorded_at": recorded_at,
            "unmerged_count": count, "matches": matches, "limitations": sorted(set(limitations))}


def publish_authorized_decision(store, *, operation, verifier, **decision):
    """Externally attested entry point for existing lifecycle/workspace publishers.

    Internal legacy staging/publishing primitives are not an access-control
    boundary. Integrations must route authorized operations through this entry
    point and establish real host permissions outside this Python process.
    """
    core.require(isinstance(store, BareGitStore) and operation in ("workspace_decision", "lifecycle_decision"), "unsupported operation")
    expected = decision.get("expected_head")
    core.require(core.sha(expected) and store.head() == expected, "stale canonical head")
    state = load_tree(store.tree(expected))
    m = state["manifest.json"]
    core.require(decision.get("repository") == m["repository"] and type(decision.get("provider_id")) is int
                 and decision["provider_id"] == m["provider_id"], "repository identity mismatch")
    request = {k: v for k,v in decision.items()}
    reference = core.require_authority(verifier, operation=operation, manifest=m, actor=decision.get("actor"),
               authorization=decision.get("authorization"), expected_head=expected,
               branch_id=decision.get("branch_id"), expected_tip=decision.get("expected_tip"),
               recorded_at=decision.get("recorded_at"), payload=request)
    publisher = publish_workspace_decision if operation == "workspace_decision" else publish_lifecycle_decision
    # Preserve the caller's approval reference and attach the verifier's
    # separate attestation in the returned receipt, not as a fabricated credential.
    result = publisher(store, **decision)
    return {**result, "authority_reference": reference}


# Installation and upgrade are deliberately limited to a trusted isolated bare
# store. The caller independently binds that store to its intended repository.
DISTRIBUTION_REPOSITORY = "vixttha/A.R.C.H-Active-Retired-Continuous-History"
PREDECESSOR = "53de42e9cd500641b024a597828ed4a26a4b6f02"
PREDECESSOR_BLOBS = {
    "LICENSE": "90abd0e6c64a135f42451762337a397bf27f4862",
    "AGENTS.md": "3e1213e4561311f4346f16b4691f8872775a024e",
    "README.md": "7c23cc309d2c0477344d90546747ee038e6119cd",
    "schemas/v1/branch-record.schema.json": "84d602ec4b40298887ec05137a8d37133c370945",
    "schemas/v1/event.schema.json": "ad85ef072a7de178386093a204938091f899a1c9",
    "schemas/v1/observation.schema.json": "e618dd5c0bb90250a06c35c01c9e623c29d1ffaa",
    "schemas/v1/operation.schema.json": "49f43caa25197bfa8548bb471b3943346f86f068",
    "schemas/v1/policy.schema.json": "d8122fb6266689454e7976c3b64baf63e1c8187b",
    "schemas/v1/report.schema.json": "1fd4665f459398931804f3e13c856441f1d3f510",
    "schemas/v1/repository.schema.json": "4ef3c228ad7dd6c085f4f7a75c659561b62306c4",
    "schemas/v1/work-scope.schema.json": "e067985b687a4a2965e23787d08d5e248feb35d3",
    "schemas/v1/workspace-membership.schema.json": "304d0fbc9802fc98eaea81f1582ab712857706f7",
    "tools/README.md": "20b4f0cf275d27eeee8fabcfc07baa303629b81e",
    "tools/arch_core.py": "12ab8a78eca191f1489caf7053500dbf304585d2",
    "tools/arch_storage.py": "9cb2c7df67401fa3c10a117d20db1f61f3044cde"
}

def inventory_heads(store):
    core.require(isinstance(store, BareGitStore), "unsupported store")
    refs = {}
    for line in store.git("for-each-ref", "--format=%(refname)%09%(objectname)%09%(symref)", "refs/heads").decode("utf-8").splitlines():
        name, tip, symbolic = line.split("\t")
        core.require(name.startswith("refs/heads/") and not symbolic and core.sha(tip), "unresolved branch reference")
        name = core.branch_name(name[len("refs/heads/"):])
        core.require(name not in refs, "duplicate branch")
        refs[name] = tip
    default = store.default_ref()
    core.require(default.startswith("refs/heads/") and default[len("refs/heads/"):] in refs, "default unavailable")
    return {"default_branch": default[len("refs/heads/"):], "refs": refs}

def discover_installation(snapshot, read_manifest=None, *, provider_id, repository):
    """Read-only discovery from caller-verified visible inventory.

    A partial inventory or unreadable manifest is never evidence of absence.
    Presence alone is not a verified installation.
    """
    if type(snapshot) is not dict or snapshot.get("coverage") not in ("complete", "partial"):
        return {"status": "unavailable"}
    refs = snapshot.get("refs")
    if type(refs) is not dict or any(not core.sha(v) for v in refs.values()):
        return {"status": "unavailable"}
    try:
        for name in refs:
            core.branch_name(name)
    except ValueError:
        return {"status": "unavailable"}
    collisions = [n for n in refs if n.casefold() == "a.r.c.h" or n.casefold().startswith("a.r.c.h/")]
    if any(n != "A.R.C.H" for n in collisions):
        return {"status": "collision", "names": sorted(collisions)}
    if "A.R.C.H" not in refs:
        return {"status": "not_found" if snapshot["coverage"] == "complete" and snapshot.get("limitations") == [] and type(snapshot.get("pages")) is int and snapshot["pages"] > 0 else "unavailable"}
    head = refs["A.R.C.H"]
    try:
        manifest = read_manifest(head)
    except Exception:
        return {"status": "unavailable", "head": head}
    try:
        core.check_schema(manifest, core.strict_json(core.schema_documents()["schemas/v1/repository.schema.json"]))
        core.require(type(provider_id) is int and manifest["provider_id"] == provider_id and manifest["repository"] == repository, "identity mismatch")
    except (ValueError, TypeError, KeyError):
        return {"status": "unresolved", "head": head}
    return {"status": "manifest_found", "head": head, "source_revision": manifest["source_revision"],
            "repository_id": manifest["id"], "full_installation_verified": False}

def verify_distribution(package, blobs, source_revision):
    core.require(core.sha(source_revision), "pinned source required")
    core.require(type(package) is dict and type(blobs) is dict and set(package) == set(blobs) == core.PACKAGE_PATHS, "distribution allowlist mismatch")
    core.require(all(type(v) is str and core.git_blob_sha(v) == blobs[p] for p,v in package.items()), "distribution blob mismatch")
    core.require(blobs["LICENSE"] == core.LICENSE_BLOB, "license mismatch")
    # Verify all running-package content, not just the Python files.
    for p in core.PACKAGE_PATHS - {"LICENSE"}:
        core.require(package[p] == (core.SCHEMA_ROOT / p).read_text(encoding="utf-8"), "distribution differs from running package")
    return core.library_digest({"source_repository": DISTRIBUTION_REPOSITORY, "source_revision": source_revision, "blobs": blobs})

def adoption_authority(verifier, *, operation, repository, provider_id, actor, authorization, rights_reference,
                       source_revision, package_digest, expected_head, inventory, recorded_at, previous_source=None):
    """Trusted external callback attests rights, provenance and operation scope.

    This is an interface, not a credential validator or sandbox. Never use an
    untrusted callback. No default allow, no automatic approval or retry.
    """
    core.require(operation in ("install", "upgrade", "recover_views") and callable(verifier), "authority unavailable")
    core.require(type(provider_id) is int and provider_id > 0 and all(core._nonblank(x) for x in (repository, actor, authorization, rights_reference)), "adoption identity/rights required")
    core.require(core.sha(source_revision) and core.sha(expected_head), "exact revisions required")
    core.instant(recorded_at)
    request = {"operation": operation, "repository": repository, "provider_id": provider_id,
               "actor": actor, "authorization": authorization, "rights_reference": rights_reference,
               "source_repository": DISTRIBUTION_REPOSITORY, "source_revision": source_revision,
               "previous_source": previous_source, "package_digest": package_digest,
               "expected_head": expected_head, "inventory_digest": core.library_digest(inventory),
               "recorded_at": recorded_at}
    try:
        receipt = verifier(core.deepcopy(request))
    except Exception as error:
        raise ValueError("adoption authority unavailable") from error
    core.require(type(receipt) is dict and set(receipt) == {"request", "allowed", "reference"}
                 and receipt["allowed"] is True and core.json_text(receipt["request"]) == core.json_text(request)
                 and core._nonblank(receipt["reference"]), "adoption authority denied or unbound")
    return receipt["reference"]

def _adoption_transaction(store, before, candidate, parent, *, create=False):
    core.require(core.sha(candidate) and core.sha(parent), "invalid candidate")
    core.require(store.git("rev-list", "--parents", "-n", "1", candidate).decode("ascii").split() == [candidate, parent], "invalid candidate ancestry")
    core.require(inventory_heads(store) == before, "host ref drift")
    # Verify every existing project ref, then create or update only A.R.C.H.
    lines = ["start"]
    for name, tip in sorted(before["refs"].items()):
        if name == "A.R.C.H":
            continue
        lines += ["option no-deref", "verify refs/heads/" + name + " " + tip]
    if create:
        lines += ["option no-deref", "create " + REF + " " + candidate]
    else:
        store.reject_symbolic_canonical()
        lines += ["option no-deref", "update " + REF + " " + candidate + " " + parent]
    lines += ["prepare", "commit", ""]
    try:
        store.git("update-ref", "--stdin", data="\n".join(lines).encode("utf-8"))
    except subprocess.CalledProcessError as error:
        raise ValueError("publication rejected; reconcile without retry") from error

def _adoption_readback(store, before, candidate, files):
    expected = {"default_branch": before["default_branch"], "refs": {**before["refs"], "A.R.C.H": candidate}}
    core.require(inventory_heads(store) == expected and store.head() == candidate and store.tree(candidate) == files,
                 "publication outcome unresolved; inspect actual refs; do not retry")
    load_tree(files)

def install_consumer(store, *, provider_id, repository, expected_default_head, expected_inventory,
                     source_revision, package, blobs, actor, authorization, rights_reference,
                     recorded_at, verifier):
    """Create only the canonical ref; no existing installation is overwritten."""
    before = inventory_heads(store)
    core.require(before == expected_inventory and before["refs"][before["default_branch"]] == expected_default_head, "host inventory drift")
    digest = verify_distribution(package, blobs, source_revision)
    snapshot = {"refs": before["refs"], "coverage": "complete", "pages": 1, "limitations": []}
    staged = core.prepare_installation(provider_id, repository, before["default_branch"], expected_default_head,
               source_revision, snapshot, package, blobs, recorded_at)
    reference = adoption_authority(verifier, operation="install", repository=repository, provider_id=provider_id,
                 actor=actor, authorization=authorization, rights_reference=rights_reference,
                 source_revision=source_revision, package_digest=digest, expected_head=expected_default_head,
                 inventory=before, recorded_at=recorded_at)
    files = staged["files"]
    load_tree(files)
    candidate = store.create(files, expected_default_head)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    _adoption_transaction(store, before, candidate, expected_default_head, create=True)
    _adoption_readback(store, before, candidate, files)
    return {"status": "bootstrap_verified", "candidate": candidate, "source_revision": source_revision,
            "package_digest": digest, "authority_reference": reference, "observation_required": True}

def _read_predecessor(files, old_package):
    core.require(type(old_package) is dict and set(old_package) == core.PACKAGE_PATHS, "previous package incomplete")
    core.require(all(core.git_blob_sha(v) == PREDECESSOR_BLOBS[p] and files.get(p) == v for p,v in old_package.items()), "previous source mismatch")
    canonical = {}
    for p,v in files.items():
        if p in core.PACKAGE_PATHS or p in VIEW_PATHS:
            continue
        core.schema_name(p)
        canonical[p] = core.strict_json(v)
    core.validate(canonical)
    core.require(canonical["manifest.json"]["source_revision"] == PREDECESSOR, "unsupported predecessor")
    return canonical

def _bind_installed(state, before, provider_id, repository):
    m = state["manifest.json"]
    core.require(type(provider_id) is int and m["provider_id"] == provider_id and m["repository"] == repository
                 and m["default_branch"] == before["default_branch"], "installed repository binding mismatch")
    core.require(not any(n != "A.R.C.H" and (n.casefold() == "a.r.c.h" or n.casefold().startswith("a.r.c.h/")) for n in before["refs"]), "canonical collision")
    return m

def upgrade_consumer(store, *, provider_id, repository, expected_head, expected_inventory,
                     source_revision, package, blobs, old_package, actor, authorization,
                     rights_reference, recorded_at, verifier):
    """One supported pre-release path: exact v0.0.0.6 to this candidate.

    No schema transformation. All canonical records except source-revision
    metadata remain byte-identical. Prior package stays in Git ancestry.
    """
    before = inventory_heads(store)
    core.require(before == expected_inventory and before["refs"].get("A.R.C.H") == expected_head and store.head() == expected_head, "host or canonical drift")
    core.require(source_revision != PREDECESSOR, "new source revision required")
    original = store.tree(expected_head)
    state = _read_predecessor(original, old_package)
    m = _bind_installed(state, before, provider_id, repository)
    core.require(all(old_package[p] == package.get(p) for p in core.SCHEMA_PATHS), "schema migration unsupported")
    package, blobs = core.deepcopy(package), core.deepcopy(blobs)
    digest = verify_distribution(package, blobs, source_revision)
    reference = adoption_authority(verifier, operation="upgrade", repository=repository, provider_id=provider_id,
                 actor=actor, authorization=authorization, rights_reference=rights_reference,
                 source_revision=source_revision, package_digest=digest, expected_head=expected_head,
                 inventory=before, recorded_at=recorded_at, previous_source=m["source_revision"])
    updated = core.deepcopy(state)
    for p in ("manifest.json", "repository/repository.json"):
        updated[p]["source_revision"] = source_revision
    files = {**package, **core.prepare_files(updated, expected_head, recorded_at)}
    for p in state:
        if p not in ("manifest.json", "repository/repository.json"):
            core.require(updated[p] == state[p], "canonical records changed")
            files[p] = original[p]
    load_tree(files)
    candidate = store.create(files, expected_head)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    _adoption_transaction(store, before, candidate, expected_head)
    _adoption_readback(store, before, candidate, files)
    return {"status": "upgrade_verified", "candidate": candidate, "previous_head": expected_head,
            "previous_source": PREDECESSOR, "source_revision": source_revision,
            "package_digest": digest, "authority_reference": reference}

def recover_views(store, *, provider_id, repository, expected_head, expected_inventory,
                  package, blobs, actor, authorization, rights_reference, recorded_at, verifier):
    """Regenerate only derived views; malformed canonical state stops recovery."""
    before = inventory_heads(store)
    core.require(before == expected_inventory and before["refs"].get("A.R.C.H") == expected_head and store.head() == expected_head, "host or canonical drift")
    original = store.tree(expected_head)
    state = load_tree(original)
    m = _bind_installed(state, before, provider_id, repository)
    digest = verify_distribution(package, blobs, m["source_revision"])
    core.require(all(original[p] == package[p] for p in core.PACKAGE_PATHS), "installed package mismatch")
    reference = adoption_authority(verifier, operation="recover_views", repository=repository, provider_id=provider_id,
                 actor=actor, authorization=authorization, rights_reference=rights_reference,
                 source_revision=m["source_revision"], package_digest=digest, expected_head=expected_head,
                 inventory=before, recorded_at=recorded_at)
    files = {**original, **core.generate_views(state, expected_head, recorded_at)}
    core.require(all(files[p] == original[p] for p in original if p not in VIEW_PATHS), "canonical data changed")
    load_tree(files)
    candidate = store.create(files, expected_head)
    core.require(store.tree(candidate) == files, "candidate tree mismatch")
    _adoption_transaction(store, before, candidate, expected_head)
    _adoption_readback(store, before, candidate, files)
    return {"status": "views_recovered", "candidate": candidate, "previous_head": expected_head,
            "authority_reference": reference, "observation_refreshed": False}


def verify_consumer(store, *, provider_id, repository, expected_head, expected_inventory,
                    source_revision, package, blobs, as_of):
    """Verify pinned installed state and both views, separately from freshness.

    Caller supplies independently verified package provenance. This read-only
    helper cannot authenticate host permissions or prove live GitHub adoption.
    """
    before = inventory_heads(store)
    core.require(before == expected_inventory and before["refs"].get("A.R.C.H") == expected_head
                 and store.head() == expected_head, "host or canonical drift")
    original = store.tree(expected_head)
    state = load_tree(original)
    m = _bind_installed(state, before, provider_id, repository)
    core.require(m["source_revision"] == source_revision, "installed source revision mismatch")
    digest = verify_distribution(package, blobs, source_revision)
    core.require(all(original[p] == package[p] for p in core.PACKAGE_PATHS), "installed package mismatch")
    ancestry = store.git("rev-list", "--parents", "-n", "1", expected_head).decode("ascii").split()
    core.require(len(ancestry) == 2 and ancestry[0] == expected_head, "unexpected installed ancestry")
    parent = ancestry[1]
    def check(index_path, markdown_path, checker):
        raw = original.get(index_path)
        if raw is None:
            index = None
        else:
            try:
                index = core.strict_json(raw)
            except (ValueError, TypeError):
                index = False
        return checker(state, parent, as_of, index, original.get(markdown_path))
    library = check("views/branch-index.json", "views/REPOSITORY-OVERVIEW.md", core.check_library_views)
    workspace = check("views/workspace-index.json", "views/WORKSPACE.md", core.check_workspace_views)
    # Generated input head must be the installed commit's actual parent.
    # Freshness describes recorded evidence, not a live provider scan.
    status = "verified" if library["integrity"] == workspace["integrity"] == "valid" else "views_require_reconciliation"
    core.require(inventory_heads(store) == before and store.head() == expected_head, "verification input drift")
    return {"status": status, "head": expected_head, "repository_id": m["id"],
            "source_revision": source_revision, "package_digest": digest,
            "library": library, "workspace": workspace,
            "observation_required": library["coverage"] != "complete" or library["freshness"] != "fresh",
            "live_provider_verified": False}
