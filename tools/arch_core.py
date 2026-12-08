"""A.R.C.H candidate core: prepare repository-local records, never mutate Git refs.

The caller is responsible for verified repository identity, authenticated authority,
complete provider coverage and an atomic expected-head publication.
"""
from copy import deepcopy
from datetime import datetime, timezone
import json
import hashlib
import re
from uuid import uuid4
from pathlib import Path

SHA = re.compile(r"[0-9a-f]{40}")
ID = re.compile(r"(br|obs|evt|repo|ws|mem|scope|report)_[0-9a-f]{32}")

def require(ok, message):
    if not ok:
        raise ValueError(message)

def sha(value):
    return isinstance(value, str) and SHA.fullmatch(value) is not None

def ident(value, prefix):
    return isinstance(value, str) and ID.fullmatch(value) is not None and value.startswith(prefix + "_")

def allocate(prefix, state):
    used = {v.get("id") for v in state.values() if isinstance(v, dict)}
    value = prefix + "_" + uuid4().hex
    require(value not in used, "identity collision")
    return value

def instant(value):
    require(isinstance(value, str), "timestamp required")
    t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(t.tzinfo is not None, "timezone required")
    return t

def now():
    return datetime.now(timezone.utc).isoformat()

def branch_name(name):
    require(isinstance(name, str) and name and name != "@" and not name.startswith("-"), "invalid branch")
    require(not any(c in name for c in "~^:?*[\\") and not any(ord(c) < 33 or ord(c) == 127 for c in name), "invalid ref characters")
    require(".." not in name and "@{" not in name and not name.endswith(".") and all(p and not p.startswith(".") and not p.endswith(".lock") for p in name.split("/")), "invalid ref components")
    return name

def json_text(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True, indent=2) + "\n"


# Bounded Draft 2020-12 keyword subset used by these shipped contracts only.
SCHEMA_NAMES = ("repository", "policy", "branch-record", "observation", "event",
                "workspace-membership", "work-scope", "report", "operation")
SCHEMA_PATHS = frozenset("schemas/v1/" + name + ".schema.json" for name in SCHEMA_NAMES)
SCHEMA_ROOT = Path(__file__).resolve().parents[1]

def strict_json(text):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "duplicate JSON key")
            result[key] = value
        return result
    def bad_constant(value):
        raise ValueError("nonfinite JSON number")
    return json.loads(text, object_pairs_hook=pairs, parse_constant=bad_constant, parse_float=bad_constant)

def check_schema(value, rule, label="$"):
    supported = {"$schema", "title", "description", "type", "properties", "required",
                 "additionalProperties", "pattern", "enum", "const", "minLength",
                 "minimum", "items", "uniqueItems", "anyOf", "format", "not"}
    require(isinstance(rule, dict) and set(rule) <= supported, "unsupported schema keyword")
    def matches(candidate, subrule):
        try:
            check_schema(candidate, subrule, label)
            return True
        except ValueError:
            return False
    if "not" in rule:
        require(not matches(value, rule["not"]), label + ": prohibited")
    if "anyOf" in rule:
        require(any(matches(value, r) for r in rule["anyOf"]), label + ": no matching schema")
    if "const" in rule:
        require(type(value) is type(rule["const"]) and value == rule["const"], label + ": wrong constant")
    if "enum" in rule:
        require(any(type(value) is type(v) and value == v for v in rule["enum"]), label + ": invalid enum")
    types = {"object": dict, "array": list, "string": str, "integer": int,
             "boolean": bool, "null": type(None)}
    if "type" in rule:
        require(rule["type"] in types and type(value) is types[rule["type"]], label + ": invalid type")
    if isinstance(value, dict):
        props = rule.get("properties", {})
        require(set(rule.get("required", ())) <= set(value), label + ": missing field")
        for key, item in value.items():
            require(isinstance(key, str), label + ": nonstring key")
            if key in props:
                check_schema(item, props[key], label + "." + key)
            else:
                extra = rule.get("additionalProperties", True)
                require(extra is not False, label + ": unknown field")
                if isinstance(extra, dict):
                    check_schema(item, extra, label + "." + key)
    if isinstance(value, list):
        if "items" in rule:
            for item in value:
                check_schema(item, rule["items"], label)
        if rule.get("uniqueItems"):
            require(len({json_text(item) for item in value}) == len(value), label + ": duplicate item")
    if isinstance(value, str):
        require(len(value) >= rule.get("minLength", 0), label + ": empty string")
        if "pattern" in rule:
            require(re.fullmatch(rule["pattern"], value) is not None, label + ": pattern mismatch")
        if "format" in rule:
            require(rule["format"] == "date-time", "unsupported format")
            require(re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:Z|[+-][0-9]{2}:[0-9]{2})", value) is not None, label + ": invalid date-time")
            instant(value)
    if type(value) is int and "minimum" in rule:
        require(value >= rule["minimum"], label + ": below minimum")

def schema_name(path):
    if path in ("manifest.json", "repository/repository.json"):
        return "repository"
    if path == "config/policy.json":
        return "policy"
    for prefix, name in (("branches/records/", "branch-record"), ("observations/runs/", "observation"),
                         ("history/events/", "event"), ("workspace/memberships/", "workspace-membership"),
                         ("workspace/scopes/", "work-scope"), ("reports/proposals/", "report"),
                         ("operations/requests/", "operation"), ("operations/receipts/", "operation")):
        if path.startswith(prefix) and path.endswith(".json"):
            return name
    raise ValueError("unsupported canonical path")

def schema_documents():
    return {path: (SCHEMA_ROOT / path).read_text(encoding="utf-8") for path in sorted(SCHEMA_PATHS)}

def validate_shapes(state):
    schemas = {name: strict_json((SCHEMA_ROOT / ("schemas/v1/" + name + ".schema.json")).read_text(encoding="utf-8"))
               for name in SCHEMA_NAMES}
    for path, value in state.items():
        require(isinstance(path, str), "invalid canonical path")
        name = schema_name(path)
        require(name != "operation", "record workflow is not enabled")
        check_schema(value, schemas[name], path)

def initial_state(provider_id, repository, default_branch, source_revision, recorded_at):
    require(isinstance(provider_id, int) and not isinstance(provider_id, bool) and provider_id > 0, "positive provider repository ID required")
    require(isinstance(repository, str) and re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repository), "owner/repository required")
    branch_name(default_branch)
    require(default_branch.casefold() != "a.r.c.h", "canonical branch conflicts with default")
    require(sha(source_revision), "source revision required")
    instant(recorded_at)
    rid = allocate("repo", {})
    wid = allocate("ws", {})
    manifest = {"schema_version": 1, "id": rid, "provider": "github", "provider_id": provider_id,
                "repository": repository, "default_branch": default_branch, "canonical_branch": "A.R.C.H",
                "source_revision": source_revision, "installed_at": recorded_at, "workspace_id": wid}
    state = {"manifest.json": manifest, "repository/repository.json": deepcopy(manifest),
             "config/policy.json": {"schema_version": 1, "observation_mode": "manual", "branch_deletion": False,
                                    "provider_writes": False, "automatic_membership": False}}
    return state

def entries(state, prefix):
    return sorted((p, v) for p, v in state.items() if p.startswith(prefix) and p.endswith(".json"))

def validate(state):
    require(isinstance(state, dict), "state must be a record mapping")
    validate_shapes(state)
    m = state.get("manifest.json", {})
    require(isinstance(m, dict) and m.get("schema_version") == 1 and ident(m.get("id"), "repo")
            and ident(m.get("workspace_id"), "ws") and m.get("provider") == "github"
            and isinstance(m.get("provider_id"), int) and not isinstance(m.get("provider_id"), bool)
            and m["provider_id"] > 0 and isinstance(m.get("repository"), str)
            and re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", m["repository"])
            and m.get("canonical_branch") == "A.R.C.H" and sha(m.get("source_revision")), "invalid manifest")
    require(state.get("repository/repository.json") == m, "repository identity mismatch")
    require(branch_name(m.get("default_branch")).casefold() != "a.r.c.h", "canonical default conflict")
    instant(m.get("installed_at"))
    require(state.get("config/policy.json") == {"schema_version": 1, "observation_mode": "manual",
            "branch_deletion": False, "provider_writes": False, "automatic_membership": False}, "unsupported policy")
    known_prefixes = {"branches/records/": "br", "observations/runs/": "obs",
                      "history/events/": "evt", "workspace/memberships/": "mem", "workspace/scopes/": "scope", "reports/proposals/": "report"}
    seen = set()
    live_names = set()
    for path, record in state.items():
        if path in ("manifest.json", "repository/repository.json", "config/policy.json"):
            continue
        prefix = next((p for p in known_prefixes if path.startswith(p)), None)
        require(prefix is not None and isinstance(record, dict), "unsupported canonical record: " + path)
        rid = record.get("id")
        require(ident(rid, known_prefixes[prefix]) and path == prefix + rid + ".json" and rid not in seen
                and record.get("schema_version") == 1 and record.get("repository_id") == m["id"], "invalid record identity")
        seen.add(rid)
        if prefix == "branches/records/":
            name = branch_name(record.get("name"))
            require(sha(record.get("tip")) and record.get("presence") in ("present", "absent"), "invalid branch observation")
            require(record.get("identity_state") in ("observed", "unresolved"), "invalid continuity")
            require(record.get("system_branch") is (name == "A.R.C.H"), "canonical branch identification mismatch")
            require(isinstance(record.get("previous_names"), list) and all(isinstance(n, str) for n in record["previous_names"]), "invalid previous names")
            require(isinstance(record.get("possible_predecessors"), list) and all(ident(i, "br") for i in record["possible_predecessors"]), "invalid candidates")
            require(ident(record.get("last_observation"), "obs"), "observation reference required")
            instant(record.get("first_seen")); instant(record.get("last_seen"))
            for field in ("purpose", "disposition", "historical_role", "activity", "completion", "integration", "restrictions"):
                require(isinstance(record.get(field), str) and bool(record[field]), "missing classification")
            if record["presence"] == "present":
                require(name not in live_names, "duplicate present branch")
                live_names.add(name)
        elif prefix == "observations/runs/":
            require(record.get("coverage") in ("complete", "partial") and isinstance(record.get("refs"), dict)
                    and isinstance(record.get("pages"), int) and not isinstance(record.get("pages"), bool)
                    and record["pages"] >= 0 and isinstance(record.get("limitations"), list)
                    and all(isinstance(x, str) for x in record["limitations"])
                    and record.get("source") == "github:branches" and sha(record.get("expected_head")), "invalid observation")
            require(record["coverage"] != "complete" or (record["pages"] > 0 and not record["limitations"]), "false complete coverage")
            require(record["coverage"] != "complete" or ("A.R.C.H" in record["refs"] and m["default_branch"] in record["refs"]), "complete inventory lacks canonical or default ref")
            require(record["coverage"] != "partial" or bool(record["limitations"]), "partial inventory lacks limitation")
            require(record["pages"] > 0 or not record["refs"], "refs without completed pages")
            require("A.R.C.H" not in record["refs"] or record["refs"]["A.R.C.H"] == record["expected_head"], "canonical head disagrees with observation")
            for name, tip in record["refs"].items():
                branch_name(name); require(sha(tip), "invalid observed tip")
            instant(record.get("recorded_at"))
        elif prefix == "history/events/":
            require(ident(record.get("branch_id"), "br") and ident(record.get("observation_id"), "obs")
                    and record.get("kind") in ("discovered", "tip_changed", "absent", "classification", "retirement", "reinstatement", "correction"), "invalid event")
            instant(record.get("recorded_at"))
        elif prefix == "workspace/memberships/":
            require(record.get("workspace_id") == m["workspace_id"] and ident(record.get("branch_id"), "br")
                    and record.get("state") in ("Participating", "Not Participating", "Unresolved")
                    and record.get("decision_status") == "accepted"
                    and isinstance(record.get("authorization"), str) and bool(record["authorization"].strip())
                    and isinstance(record.get("scope_ids"), list) and all(ident(i, "scope") for i in record["scope_ids"]), "invalid membership")
            instant(record.get("recorded_at"))
        elif prefix == "workspace/scopes/":
            require(ident(record.get("branch_id"), "br") and sha(record.get("base")) and sha(record.get("head"))
                    and record.get("release_condition") in ("Unreleased", "Released", "Mixed", "Unknown", "Not Applicable")
                    and isinstance(record.get("description"), str) and bool(record["description"].strip()), "invalid scope")
    records = {r["id"]: r for _, r in entries(state, "branches/records/")}
    obs = {r["id"]: r for _, r in entries(state, "observations/runs/")}
    scopes = {r["id"]: r for _, r in entries(state, "workspace/scopes/")}
    for r in records.values():
        require(r["last_observation"] in obs and all(i in records and i != r["id"] for i in r["possible_predecessors"]), "dangling branch evidence")
        evidence = obs[r["last_observation"]]
        if r["presence"] == "present":
            require(evidence["refs"].get(r["name"]) == r["tip"] and evidence["recorded_at"] == r["last_seen"], "branch facts contradict receipt")
        else:
            require(evidence["coverage"] == "complete" and r["name"] not in evidence["refs"], "absence lacks complete receipt")
    for _, r in entries(state, "history/events/"):
        require(r["branch_id"] in records and r["observation_id"] in obs, "dangling event")
    for r in scopes.values():
        require(r["branch_id"] in records, "dangling scope")
    for _, r in entries(state, "workspace/memberships/"):
        require(r["branch_id"] in records and all(i in scopes and scopes[i]["branch_id"] == r["branch_id"] for i in r["scope_ids"]), "dangling membership")
        if r["state"] == "Participating":
            require(bool(r["scope_ids"]), "participation requires work scope")
    validate_history(state, records, obs)
    validate_workspace_records(state, records, scopes)
    validate_lifecycle(state, records, obs)
    validate_reports(state, records)
    return True


def validate_history(state, records, observations):
    """Replay observation-only history, not accepted lifecycle or rename events."""
    installed = instant(state["manifest.json"]["installed_at"])
    ordered = sorted(observations.values(), key=lambda o: instant(o["recorded_at"]))
    seen_times = set()
    by_obs = {}
    for _, event in entries(state, "history/events/"):
        if event["kind"] in ("discovered", "tip_changed", "absent"):
            by_obs.setdefault(event["observation_id"], []).append(event)
    replay = {}
    for observation in ordered:
        when = instant(observation["recorded_at"])
        require(when >= installed and when not in seen_times, "invalid observation chronology")
        seen_times.add(when)
        pending = {}
        for event in by_obs.get(observation["id"], []):
            bid = event["branch_id"]
            require(bid not in pending and event["recorded_at"] == observation["recorded_at"], "ambiguous event receipt")
            pending[bid] = event
        prior = {bid: dict(r) for bid, r in replay.items()}
        live = {r["name"]: bid for bid, r in prior.items() if r["presence"] == "present"}
        refs = observation["refs"]
        stamp = observation["recorded_at"]
        for name, tip in refs.items():
            bid = live.get(name)
            after = {"name": name, "tip": tip, "presence": "present"}
            if bid is None:
                matches = [(i, e) for i, e in pending.items() if e["kind"] == "discovered" and e["after"] == after]
                require(len(matches) == 1, "missing or duplicate discovery event")
                bid, event = matches[0]
                require(bid not in replay and event["before"] is None, "discovery reuses identity")
                del pending[bid]
                candidates = sorted(i for i, r in prior.items() if ((r["name"] == name or r["tip"] == tip) and r["name"] not in refs) or (r["name"] == name and r["presence"] == "absent"))
                replay[bid] = {**after, "first_seen": stamp, "last_seen": stamp, "last_observation": observation["id"],
                               "possible_predecessors": candidates, "identity_state": "unresolved" if candidates else "observed"}
            else:
                previous = replay[bid]
                before = {k: previous[k] for k in ("name", "tip", "presence")}
                if previous["tip"] != tip:
                    event = pending.pop(bid, None)
                    require(event is not None and event["kind"] == "tip_changed" and event["before"] == before and event["after"] == after, "invalid tip transition")
                previous.update(after, last_seen=stamp, last_observation=observation["id"])
        if observation["coverage"] == "complete":
            for name, bid in live.items():
                if name in refs:
                    continue
                previous = replay[bid]
                before = {k: previous[k] for k in ("name", "tip", "presence")}
                after = {**before, "presence": "absent"}
                event = pending.pop(bid, None)
                require(event is not None and event["kind"] == "absent" and event["before"] == before and event["after"] == after, "invalid absence transition")
                previous.update(after, last_observation=observation["id"])
        require(not pending, "unexpected observation events")
    require(set(replay) == set(records), "missing branch history or record")
    for bid, expected in replay.items():
        require(all(records[bid][k] == v for k, v in expected.items()), "canonical branch contradicts replay")
        require(not records[bid]["previous_names"], "rename history unsupported in this checkpoint")

def collect_pages(fetch_page, max_pages=100):
    """Read-only adapter boundary. Callback returns (list of GitHub branch objects, has_next).
    Caller must verify repository ID and supply authenticated GET requests for that repository.
    Failures are partial; no host writes are exposed.
    """
    require(type(max_pages) is int and 0 < max_pages <= 10000, "invalid page limit")
    refs, pages, limitations = {}, 0, []
    for n in range(1, max_pages + 1):
        try:
            items, more = fetch_page(n)
            require(isinstance(items, list) and isinstance(more, bool), "malformed page")
            batch = {}
            for item in items:
                name = branch_name(item["name"])
                tip = item["commit"]["sha"]
                require(sha(tip) and name not in refs and name not in batch, "duplicate or malformed ref")
                batch[name] = tip
            require(not more or bool(batch), "empty nonterminal page")
            refs.update(batch); pages += 1
            if not more:
                return {"refs": refs, "pages": pages, "coverage": "complete", "limitations": []}
        except Exception:
            limitations.append("page unavailable or invalid: " + str(n))
            break
    if not limitations:
        limitations.append("page bound reached")
    return {"refs": refs, "pages": pages, "coverage": "partial", "limitations": limitations}

def prepare_observation(state, snapshot, provider_id, expected_head, recorded_at):
    """Return a complete candidate mapping; input and host are unchanged."""
    validate(state)
    require(sha(expected_head), "expected canonical head required")
    require(type(provider_id) is int and provider_id == state["manifest.json"]["provider_id"], "wrong repository")
    require(instant(recorded_at) >= instant(state["manifest.json"]["installed_at"]), "observation predates installation")
    for _, previous in entries(state, "observations/runs/"):
        require(instant(recorded_at) > instant(previous["recorded_at"]), "observation must advance time")
    require(type(snapshot) is dict and set(snapshot) == {"refs", "pages", "coverage", "limitations"}, "malformed observation snapshot")
    result = deepcopy(state)
    rid = result["manifest.json"]["id"]
    oid = allocate("obs", result)
    obs = {"schema_version": 1, "id": oid, "repository_id": rid, "source": "github:branches",
           "recorded_at": recorded_at, "expected_head": expected_head,
           **{key: deepcopy(snapshot[key]) for key in ("refs", "pages", "coverage", "limitations")}}
    check_schema(obs, strict_json((SCHEMA_ROOT / "schemas/v1/observation.schema.json").read_text(encoding="utf-8")))
    result["observations/runs/" + oid + ".json"] = obs
    prior = entries(result, "branches/records/")
    by_name = {r["name"]: (p, r) for p, r in prior if r["presence"] == "present"}
    def event(kind, record, before):
        eid = allocate("evt", result)
        result["history/events/" + eid + ".json"] = {"schema_version": 1, "id": eid, "repository_id": rid,
            "branch_id": record["id"], "observation_id": oid, "kind": kind, "recorded_at": recorded_at,
            "before": before, "after": {"name": record["name"], "tip": record["tip"], "presence": record["presence"]}}
    for name, tip in sorted(obs["refs"].items()):
        branch_name(name); require(sha(tip), "invalid observed tip")
        if name in by_name:
            path, record = by_name[name]
            before = {"name": name, "tip": record["tip"], "presence": record["presence"]}
            record["tip"], record["last_seen"], record["last_observation"] = tip, recorded_at, oid
            if before["tip"] != tip:
                event("tip_changed", record, before)
        else:
            bid = allocate("br", result)
            candidates = [r["id"] for _, r in prior if (r["name"] == name or r["tip"] == tip) and r["name"] not in obs["refs"]]
            # Reused names are never silently reattached, even if the tip is unchanged.
            candidates += [r["id"] for _, r in prior if r["name"] == name and r["presence"] == "absent"]
            record = {"schema_version": 1, "id": bid, "repository_id": rid, "name": name, "tip": tip,
                      "presence": "present", "system_branch": name == "A.R.C.H", "identity_state": "unresolved" if candidates else "observed",
                      "possible_predecessors": sorted(set(candidates)), "previous_names": [],
                      "first_seen": recorded_at, "last_seen": recorded_at, "last_observation": oid,
                      **{f: "Unknown" for f in ("purpose", "disposition", "historical_role", "activity",
                                                  "completion", "integration", "restrictions")}}
            result["branches/records/" + bid + ".json"] = record
            event("discovered", record, None)
    if obs["coverage"] == "complete":
        for name, (_, record) in by_name.items():
            if name not in obs["refs"]:
                before = {"name": name, "tip": record["tip"], "presence": "present"}
                record["presence"], record["last_observation"] = "absent", oid
                event("absent", record, before)
    validate(result)
    return result

def markdown_literal(s):
    # Encode untrusted text as HTML entities, not markup or a link.
    return "".join(c if c.isalnum() or c == " " else "&#" + str(ord(c)) + ";" for c in str(s))


# Repository Branch Library: derived, read-only projections over validated records.
LIBRARY_DIMENSIONS = ("purpose", "disposition", "historical_role", "activity",
                      "completion", "integration", "restrictions", "identity_state",
                      "presence", "current_presence", "freshness", "system_branch",
                      "default_branch", "attention")

def library_digest(state):
    return hashlib.sha256(json_text(state).encode("utf-8")).hexdigest()

def _library_projection(state, source_head, generated_at, stale_after_seconds):
    require(sha(source_head), "source head required")
    at = instant(generated_at)
    require(type(stale_after_seconds) is int and stale_after_seconds > 0, "positive freshness threshold required")
    manifest = state["manifest.json"]
    observations = {r["id"]: r for _, r in entries(state, "observations/runs/")}
    latest = max(observations.values(), key=lambda r: instant(r["recorded_at"]), default=None)
    require(latest is None or at >= instant(latest["recorded_at"]), "view predates observation")
    require(at >= instant(manifest["installed_at"]), "view predates installation")
    require(all(at >= instant(report_time(e)) for _, e in entries(state, "reports/proposals/")), "view predates report history")
    require(all(at >= instant(e["recorded_at"]) for _, e in entries(state, "history/events/")), "view predates recorded history")
    by_branch = {}
    for path, event in entries(state, "history/events/"):
        by_branch.setdefault(event["branch_id"], []).append((path, event))
    rows = []
    reports = report_projection(state, generated_at)
    for path, record in entries(state, "branches/records/"):
        row = deepcopy(record)
        receipt = observations[record["last_observation"]]
        observed_at = instant(receipt["recorded_at"])
        history = sorted(by_branch.get(record["id"], []),
                         key=lambda p: (instant(p[1]["recorded_at"]), p[1]["id"]))
        # A partial scan never confirms an omitted ref is still present or absent.
        current = record["presence"] if latest and receipt["id"] == latest["id"] else "unresolved"
        # A complete later inventory confirms an already absent lineage remains
        # absent unless its name has been reused; do not conflate that new lineage.
        if latest and latest["coverage"] == "complete" and record["presence"] == "absent":
            current = "absent"
        fresh = "stale" if (at - observed_at).total_seconds() >= stale_after_seconds else "fresh"
        attention = []
        if fresh == "stale":
            attention.append("stale_observation")
        if current == "unresolved":
            attention.append("presence_unresolved")
        if record["identity_state"] == "unresolved":
            attention.append("identity_unresolved")
        if record["activity"] == "Blocked":
            attention.append("recorded_blocked")
        if record["completion"] == "Incomplete":
            attention.append("recorded_incomplete")
        claims = reports.get(record["id"], [])
        if any(c["effective_status"] == "unresolved" for c in claims):
            attention.append("report_reconciliation_required")
        if any(c["effective_status"] == "pending" and c["proposal"]["proposed_field"] == "blocker" for c in claims):
            attention.append("reported_blocker")
        row.update({
            "reports": claims,
            "record_path": path,
            "current_presence": current,
            "freshness": fresh,
            "default_branch": record["name"] == manifest["default_branch"] and current == "present",
            "bound_default_name": record["name"] == manifest["default_branch"],
            "attention": attention,
            "observation_path": "observations/runs/" + receipt["id"] + ".json",
            "observation_source": receipt["source"],
            "observation_recorded_at": receipt["recorded_at"],
            "observation_coverage": receipt["coverage"],
            "observation_limitations": deepcopy(receipt["limitations"]),
            "history": [{"path": p, "id": e["id"], "kind": e["kind"], "recorded_at": e["recorded_at"],
                         "before": deepcopy(e["before"]), "after": deepcopy(e["after"]),
                         "observation_path": "observations/runs/" + e["observation_id"] + ".json",
                         **({"decision": deepcopy(e)} if e["kind"] in LIFECYCLE_KINDS else {})}
                        for p, e in history],
            "source_reference": {"repository": manifest["repository"], "commit": record["tip"],
                                 "reachability": "unverified"},
            "classification_provenance": "decision_recorded_not_authenticated" if any(e["kind"] in LIFECYCLE_KINDS for _, e in history) else "recorded_not_authenticated",
            "relationship_status": "not_evaluated",
            "context_status": "not_recorded"
        })
        rows.append(row)
    rows.sort(key=lambda row: (row["name"].casefold(), row["name"], row["id"]))
    coverage = latest["coverage"] if latest else "unavailable"
    freshness = ("unavailable" if latest is None else
                 "stale" if (at - instant(latest["recorded_at"])).total_seconds() >= stale_after_seconds else "fresh")
    return {"view_version": 1, "repository": manifest["repository"], "repository_id": manifest["id"],
            "source_head": source_head, "generated_at": generated_at, "canonical_digest": library_digest(state),
            "coverage": coverage, "freshness": freshness, "stale_after_seconds": stale_after_seconds,
            "observation_id": latest["id"] if latest else None,
            "last_observed_at": latest["recorded_at"] if latest else None,
            "observation_source": latest["source"] if latest else None,
            "observation_path": "observations/runs/" + latest["id"] + ".json" if latest else None,
            "limitations": deepcopy(latest["limitations"]) if latest else ["no observation recorded"],
            "counts": {"total": len(rows),
                       **{key: sum(r["current_presence"] == key for r in rows)
                          for key in ("present", "absent", "unresolved")}},
            "branches": rows}

def repository_library(state, source_head, generated_at, stale_after_seconds=604800):
    """Read-only inventory at explicit evaluation time; seven-day default is advisory."""
    validate(state)
    return _library_projection(state, source_head, generated_at, stale_after_seconds)

def search_library(state, source_head, generated_at, *, query="", filters=None,
                   offset=0, limit=100, stale_after_seconds=604800):
    """Search canonical records, not a user-edited or stale index. AND filters."""
    require(isinstance(query, str), "query must be text")
    require(type(offset) is int and offset >= 0 and type(limit) is int and 1 <= limit <= 1000,
            "invalid result window")
    filters = {} if filters is None else filters
    require(type(filters) is dict and set(filters) <= set(LIBRARY_DIMENSIONS), "unsupported filter")
    for key, value in filters.items():
        require(type(value) is (bool if key in ("system_branch", "default_branch") else str), "invalid filter value")
    index = repository_library(state, source_head, generated_at, stale_after_seconds)
    terms = query.casefold().split()
    matches = []
    for row in index["branches"]:
        if any((value not in row[key] if key == "attention" else row[key] != value) for key, value in filters.items()):
            continue
        # Only recorded fields; never open historical source or infer relationships.
        values = [row[key] for key in ("id", "name", "tip", "purpose", "disposition", "historical_role",
                                      "activity", "completion", "integration", "restrictions", "identity_state",
                                      "presence", "current_presence", "freshness")]
        values += row["previous_names"] + row["possible_predecessors"] + row["attention"]
        for event in row["history"]:
            values.extend((event["id"], event["kind"], event["recorded_at"]))
            for transition in (event["before"], event["after"]):
                if transition:
                    values.extend(transition.values())
            if "decision" in event:
                decision = event["decision"]
                values.extend([decision["reason"], decision["lessons"] or "", decision["tree"]])
                values.extend(decision["before_classification"].values())
                values.extend(decision["after_classification"].values())
        for claim in row["reports"]:
            values.extend(claim["proposal"][k] for k in ("id", "proposed_field", "proposed_value", "reason"))
        haystack = "\n".join(values).casefold()
        if all(term in haystack for term in terms):
            matches.append(row)
    return {**{k: v for k, v in index.items() if k != "branches"},
            "match_count": len(matches), "offset": offset, "limit": limit,
            "next_offset": offset + limit if offset + limit < len(matches) else None,
            "branches": matches[offset:offset + limit]}

def inspect_library_record(state, source_head, generated_at, branch_id, stale_after_seconds=604800):
    require(ident(branch_id, "br"), "stable branch ID required")
    index = repository_library(state, source_head, generated_at, stale_after_seconds)
    for row in index["branches"]:
        if row["id"] == branch_id:
            return row
    raise ValueError("branch identity not found")

def verify_library_view(state, source_head, generated_at, stored, stale_after_seconds=604800):
    """Compare full derived content; never trust digest or metadata alone."""
    expected = repository_library(state, source_head, generated_at, stale_after_seconds)
    try:
        return type(stored) is dict and json_text(stored) == json_text(expected)
    except (TypeError, ValueError):
        return False


def check_library_views(state, source_head, as_of, stored_index, stored_markdown,
                        stale_after_seconds=604800):
    """Verify both projections and separately assess observation age at as_of.

    source_head identifies the independently pinned generation input, not the
    containing output commit. The caller verifies that relationship separately.
    """
    current = repository_library(state, source_head, as_of, stale_after_seconds)
    result = {"integrity": "invalid", "coverage": current["coverage"],
              "freshness": current["freshness"], "regeneration_required": True}
    if stored_index is None or stored_markdown is None:
        result["integrity"] = "missing"
        return result
    if type(stored_index) is not dict or type(stored_markdown) is not str:
        return result
    try:
        stored_time = stored_index.get("generated_at")
        if instant(stored_time) > instant(as_of):
            return result
        if stored_index.get("source_head") != source_head or stored_index.get("canonical_digest") != current["canonical_digest"]:
            result["integrity"] = "outdated"
            return result
        expected = repository_library(state, source_head, stored_time, stale_after_seconds)
        if json_text(stored_index) != json_text(expected) or stored_markdown != render_repository_library(expected):
            return result
    except (TypeError, ValueError, OverflowError):
        return result
    result["integrity"] = "valid"
    # Refresh only if the time-sensitive labels have changed, not just because
    # the evaluation timestamp differs. Regeneration never refreshes evidence.
    by_id = {row["id"]: row for row in expected["branches"]}
    result["regeneration_required"] = (expected["freshness"] != current["freshness"] or
        any(row["freshness"] != by_id[row["id"]]["freshness"] or row["reports"] != by_id[row["id"]]["reports"] for row in current["branches"]))
    return result

def render_repository_library(index):
    lines = ["# Repository Branch Library", "",
             "Derived navigation only. Canonical records remain authoritative.", "",
             "Repository: " + markdown_literal(index["repository"]),
             "", "Source head: " + index["source_head"],
             "", "Generated: " + markdown_literal(index["generated_at"]),
             "", "Coverage: " + index["coverage"] + " | Freshness: " + index["freshness"],
             "", "Observation source: " + markdown_literal(index["observation_source"] or "unavailable"),
             "", "Last observed: " + markdown_literal(index["last_observed_at"] or "unavailable"),
             "", "[Workspace Branch Coordination](WORKSPACE.md) · [Machine-readable index](branch-index.json)", "",
             "Recorded SHAs are references, not backups. Source reachability, dependencies and classification authority are not verified by this view.",
             "", "Known identities: " + str(index["counts"]["total"]) + " | Present: " + str(index["counts"]["present"]) +
             " | Absent: " + str(index["counts"]["absent"]) + " | Unresolved: " + str(index["counts"]["unresolved"]), ""]
    if index["observation_path"]:
        lines += ["[Latest observation receipt](../" + index["observation_path"] + ")", ""]
    for limitation in index["limitations"]:
        lines.append("- Coverage limitation: " + markdown_literal(limitation))
    lines += ["", "## Inventory", "",
              "Search the JSON index or use the read-only library helper to filter independent dimensions. Attention labels are advisory.", "",
              "| Branch / canonical record | Presence / freshness | Purpose / disposition / historical role | Activity / completion / integration / restrictions | Evidence / history |",
              "| --- | --- | --- | --- | --- |"]
    for row in index["branches"]:
        label = "[" + markdown_literal(row["name"]) + "](../" + row["record_path"] + ")"
        if row["system_branch"]:
            label += " (canonical system branch)"
        if row["default_branch"]:
            label += " (default branch)"
        elif row["bound_default_name"]:
            label += " (bound default name; presence not confirmed)"
        status = row["current_presence"] + " / " + row["freshness"] + " / identity " + row["identity_state"]
        if row["attention"]:
            status += " / " + ", ".join(row["attention"])
        lifecycle = " / ".join(markdown_literal(row[key]) for key in ("purpose", "disposition", "historical_role"))
        condition = " / ".join(markdown_literal(row[key]) for key in ("activity", "completion", "integration", "restrictions"))
        evidence = "[Observation](../" + row["observation_path"] + ") · tip " + row["tip"]
        if row["history"]:
            evidence += " · [" + row["history"][-1]["kind"] + "](../" + row["history"][-1]["path"] + ") · " + str(len(row["history"])) + " event(s)"
        if row["previous_names"]:
            evidence += " · prior names: " + ", ".join(markdown_literal(n) for n in row["previous_names"])
        if row["reports"]:
            evidence += " · " + " · ".join("[report " + c["effective_status"] + "](../" + c["proposal_path"] + ")" for c in row["reports"])
        lines.append("| " + " | ".join((label, status, lifecycle, condition, evidence)) + " |")
    lines += ["", "Each row links to the latest branch receipt and most recent event; the machine-readable index lists every recorded event and its evidence. Recorded classifications are not authenticated decisions.", ""]
    return "\n".join(lines).rstrip() + "\n"


# One repository-local workspace. Accepted decisions and observation confidence
# are separate; no provider or lifecycle operation is implied by a decision.
WORKSPACE_DECISION_FIELDS = frozenset(("actor", "reason", "expected_head", "expected_tip", "previous_membership_id", "evidence", "basis"))
WORK_SCOPE_FIELDS = frozenset(("recorded_at", "integration", "work_condition", "release_evidence",
                              "context_evidence", "blockers", "next_context", "relationships"))

def _extended(record, fields):
    present = fields & set(record)
    require(not present or present == fields, "incomplete workspace provenance")
    return bool(present)

def _nonblank(value):
    return isinstance(value, str) and bool(value.strip())

def _check_evidence(items, when, revision=None):
    for item in items:
        require(_nonblank(item["source"]) and _nonblank(item["reference"]), "blank evidence")
        require(instant(item["recorded_at"]) <= when, "evidence postdates record")
        require(revision is None or item["revision"] == revision, "evidence revision mismatch")

def validate_workspace_records(state, records, scopes):
    installed = instant(state["manifest.json"]["installed_at"])
    for scope in scopes.values():
        if not _extended(scope, WORK_SCOPE_FIELDS):
            continue
        when = instant(scope["recorded_at"])
        require(when >= instant(records[scope["branch_id"]]["first_seen"]), "scope predates branch discovery")
        _check_evidence(scope["release_evidence"], when, scope["head"])
        _check_evidence(scope["context_evidence"], when, scope["head"])
        require(scope["release_condition"] in ("Unknown", "Not Applicable") or bool(scope["release_evidence"]), "release condition lacks revision evidence")
        require(bool(scope["context_evidence"]), "work scope lacks revision evidence")
        require(all(_nonblank(x) for x in scope["blockers"]), "blank blocker")
        require(scope["next_context"] is None or _nonblank(scope["next_context"]), "blank continuation")
        for relation in scope["relationships"]:
            require(relation["branch_id"] in records and relation["branch_id"] != scope["branch_id"], "invalid workspace relationship")
            _check_evidence([relation["evidence"]], when, scope["head"])
    previous = {}
    last_current = {}
    memberships = sorted((r for _, r in entries(state, "workspace/memberships/")),
                         key=lambda r: (instant(r["recorded_at"]), r["id"]))
    for member in memberships:
        branch = records[member["branch_id"]]
        when = instant(member["recorded_at"])
        old = previous.get(branch["id"])
        require(when >= installed and when >= instant(branch["first_seen"]), "decision predates discovery")
        require(old is None or when > instant(old["recorded_at"]), "ambiguous membership chronology")
        if _extended(member, WORKSPACE_DECISION_FIELDS):
            require(member["previous_membership_id"] == (old["id"] if old else None), "membership ancestry mismatch")
            require(_nonblank(member["actor"]) and _nonblank(member["reason"]), "decision provenance required")
            require(bool(member["evidence"]), "decision evidence required")
            _check_evidence(member["evidence"], when, member["expected_head"])
            selected = [scopes[sid] for sid in member["scope_ids"]]
            require(all(_extended(s, WORK_SCOPE_FIELDS) and instant(s["recorded_at"]) <= when for s in selected), "decision scope lacks provenance or postdates decision")
            basis = member["basis"]
            require(basis in {"Participating": ("current_work",), "Unresolved": ("uncertainty",),
                              "Not Participating": ("released", "withdrawn", "excluded")}[member["state"]], "decision basis conflicts with membership")
            if member["state"] == "Participating":
                require(any(s["release_condition"] in ("Unreleased", "Mixed") for s in selected), "participation requires evidenced unreleased scope")
            outstanding = last_current.get(branch["id"])
            if basis == "released":
                require(bool(selected) and all(s["release_condition"] == "Released" for s in selected), "release closure requires released scopes")
                if outstanding:
                    former = [scopes[sid] for sid in outstanding["scope_ids"] if scopes[sid]["release_condition"] != "Released"]
                    require(all(any((s["base"], s["head"]) == (p["base"], p["head"]) for s in selected) for p in former),
                            "release closure leaves prior scope unreconciled")
            if basis == "excluded":
                require(outstanding is None, "participating work requires release or explicit withdrawal")
                require(not any(s["release_condition"] in ("Unreleased", "Mixed") for s in selected), "exclusion conflicts with unreleased scope")
        else:
            require(old is None or not _extended(old, WORKSPACE_DECISION_FIELDS), "legacy decision cannot supersede evidenced decision")
        if member["state"] == "Participating":
            last_current[branch["id"]] = member
        elif member["state"] == "Not Participating":
            last_current.pop(branch["id"], None)
        previous[branch["id"]] = member



# Authority is externally established, never derived from a report or role label.
AUTHORITY_OPERATIONS = {"read": "Reader", "submit_report": "Reporter",
                        "review_report": "Approver", "workspace_decision": "Approver",
                        "lifecycle_decision": "Approver"}

def require_authority(verifier, *, operation, manifest, actor, authorization,
                      expected_head, branch_id, expected_tip, recorded_at, payload):
    """Trusted host callback must explicitly attest the exact request.

    No default verifier, role inheritance, cached approval or credential storage.
    A caller-controlled callback is not an authentication/security boundary.
    """
    require(operation in AUTHORITY_OPERATIONS and callable(verifier), "unsupported or unavailable authority verifier")
    require(all(_nonblank(x) for x in (actor, authorization)), "authority reference required")
    require(sha(expected_head) and sha(expected_tip) and ident(branch_id, "br"), "invalid authority target")
    instant(recorded_at)
    request = {"operation": operation, "required_role": AUTHORITY_OPERATIONS[operation],
               "repository": manifest["repository"], "provider_id": manifest["provider_id"],
               "repository_id": manifest["id"], "actor": actor, "authorization": authorization,
               "expected_head": expected_head, "branch_id": branch_id, "expected_tip": expected_tip,
               "recorded_at": recorded_at, "payload_digest": library_digest(payload)}
    try:
        receipt = verifier(deepcopy(request))
    except Exception as error:
        raise ValueError("authority verification unavailable") from error
    require(type(receipt) is dict and set(receipt) == {"request", "allowed", "reference"}
            and receipt["allowed"] is True and json_text(receipt["request"]) == json_text(request)
            and _nonblank(receipt["reference"]), "authority denied or unbound")
    return receipt["reference"]

def report_time(record):
    return record["submitted_at"] if record.get("record_type") == "proposal" else record["reviewed_at"]

def _report_records(state):
    proposals, reviews = {}, {}
    for _, record in entries(state, "reports/proposals/"):
        if record.get("record_type") == "proposal":
            proposals[record["id"]] = record
        elif record.get("record_type") == "review":
            reviews.setdefault(record["report_id"], []).append(record)
        else:
            raise ValueError("design-only report is not canonical")
    for chain in reviews.values():
        chain.sort(key=lambda e: (instant(e["reviewed_at"]), e["id"]))
    return proposals, reviews

def _accepted_report_matches(state, proposal, review):
    path = review["decision_path"]
    decision = state.get(path) if isinstance(path, str) else None
    require(decision is not None and decision.get("branch_id") == proposal["branch_id"], "accepted report requires matching authoritative record")
    field, value = proposal["proposed_field"], proposal["proposed_value"]
    if field in ("purpose", "activity", "completion"):
        require(path.startswith("history/events/") and decision.get("kind") in LIFECYCLE_KINDS
                and decision["after_classification"][field] == value
                and decision["before"]["tip"] == proposal["expected_tip"], "accepted classification evidence mismatch")
        stamp = decision["recorded_at"]
    elif field == "membership":
        require(path.startswith("workspace/memberships/") and decision["state"] == value
                and decision.get("expected_tip") == proposal["expected_tip"]
                and _extended(decision, WORKSPACE_DECISION_FIELDS), "accepted membership evidence mismatch")
        stamp = decision["recorded_at"]
    else:
        require(path.startswith("workspace/scopes/") and _extended(decision, WORK_SCOPE_FIELDS)
                and decision["head"] == proposal["expected_tip"], "accepted scope evidence mismatch")
        matches = {"blocker": value in decision["blockers"], "continuation": value == decision["next_context"],
                   "dependency": any(r["branch_id"] == value for r in decision["relationships"]),
                   "release_condition": value == decision["release_condition"]}
        require(matches[field], "accepted scope value mismatch")
        # A scope alone is not an accepted decision.
        members = [d for _, d in entries(state, "workspace/memberships/") if decision["id"] in d["scope_ids"]
                   and _extended(d, WORKSPACE_DECISION_FIELDS)
                   and instant(proposal["submitted_at"]) <= instant(d["recorded_at"]) <= instant(review["reviewed_at"])]
        require(bool(members), "scope not linked to accepted membership")
        stamp = min(m["recorded_at"] for m in members)
    require(instant(proposal["submitted_at"]) <= instant(stamp) <= instant(review["reviewed_at"]), "decision time outside report review")

def validate_reports(state, branches):
    proposals, reviews = _report_records(state)
    for p in proposals.values():
        branch = branches.get(p["branch_id"])
        require(branch is not None and instant(p["submitted_at"]) >= instant(branch["first_seen"]), "report target invalid")
        require(all(_nonblank(p[k]) for k in ("reporter", "source", "reason", "proposed_value", "authorization", "authority_reference")), "blank report provenance")
        require(all(_nonblank(x["reference"]) for x in p["evidence"]) and all(_nonblank(x) for x in p["limitations"]), "blank report evidence")
    for rid, chain in reviews.items():
        require(rid in proposals, "review without proposal")
        p = proposals[rid]
        previous = None
        for review in chain:
            require(review["branch_id"] == p["branch_id"] and review["expected_tip"] == p["expected_tip"], "review target mismatch")
            require(instant(review["reviewed_at"]) >= instant(p["submitted_at"]) and
                    (previous is None or instant(review["reviewed_at"]) > instant(previous["reviewed_at"])), "review chronology conflict")
            require(review["previous_review_id"] == (previous["id"] if previous else None), "review ancestry mismatch")
            require(previous is None or previous["review_status"] == "unresolved" or
                    (previous["review_status"] == "accepted" and review["review_status"] == "superseded"), "terminal review cannot be overwritten")
            require(all(_nonblank(review[k]) for k in ("reviewer", "reason", "authorization", "authority_reference")), "blank review provenance")
            if review["review_status"] == "accepted":
                require(bool(p["evidence"]) and not p["limitations"] and any(e["revision"] == p["expected_tip"] for e in p["evidence"]), "accepted report evidence incomplete")
                _accepted_report_matches(state, p, review)
            else:
                require(review["decision_path"] is None, "nonaccepted review claims authority")
            if review["review_status"] == "superseded":
                replacement = proposals.get(review["superseded_by"])
                require(replacement is not None and replacement["id"] != rid
                        and replacement["branch_id"] == p["branch_id"]
                        and replacement["proposed_field"] == p["proposed_field"]
                        and instant(p["submitted_at"]) < instant(replacement["submitted_at"]) <= instant(review["reviewed_at"]), "invalid supersession")
            else:
                require(review["superseded_by"] is None, "unexpected supersession")
            previous = review

def _report_target(state, provider_id, repository, expected_head, branch_id, expected_tip, recorded_at):
    validate(state)
    m = state["manifest.json"]
    require(type(provider_id) is int and provider_id == m["provider_id"] and repository == m["repository"], "repository identity mismatch")
    require(sha(expected_head) and sha(expected_tip) and ident(branch_id, "br"), "invalid report target")
    at = instant(recorded_at)
    require(all(at >= instant(report_time(e)) for _, e in entries(state, "reports/proposals/")), "report predates recorded history")
    require(all(at >= instant(e["recorded_at"]) for _, e in entries(state, "observations/runs/")), "report predates observation")
    require(all(at >= instant(e["recorded_at"]) for _, e in entries(state, "history/events/")), "report predates lifecycle history")
    require(all(at >= instant(e["recorded_at"]) for _, e in entries(state, "workspace/memberships/")), "report predates workspace history")
    branch = state.get("branches/records/" + branch_id + ".json")
    require(branch is not None, "unknown stable branch ID")
    return m, branch

def prepare_report(state, *, provider_id, repository, expected_head, branch_id, expected_tip,
                   reporter, source, authorization, proposed_field, proposed_value, reason,
                   evidence, confidence, limitations, recorded_at, verifier):
    m, branch = _report_target(state, provider_id, repository, expected_head, branch_id, expected_tip, recorded_at)
    require(expected_tip == branch["tip"], "report revision drift; preserve old report or re-evaluate")
    result = deepcopy(state)
    rid = allocate("report", result)
    payload = {"schema_version": 1, "id": rid, "repository_id": m["id"], "branch_id": branch_id,
               "expected_head": expected_head, "expected_tip": expected_tip, "record_type": "proposal",
               "reporter": reporter, "source": source, "submitted_at": recorded_at, "authority": "Reporter",
               "authorization": authorization, "proposed_field": proposed_field, "proposed_value": proposed_value,
               "reason": reason, "evidence": deepcopy(evidence), "confidence": confidence,
               "limitations": deepcopy(limitations), "review_status": "pending"}
    reference = require_authority(verifier, operation="submit_report", manifest=m, actor=reporter,
                                  authorization=authorization, expected_head=expected_head,
                                  branch_id=branch_id, expected_tip=expected_tip, recorded_at=recorded_at,
                                  payload={k: v for k,v in payload.items() if k != "id"})
    payload["authority_reference"] = reference
    result["reports/proposals/" + rid + ".json"] = payload
    validate(result)
    return result

def prepare_report_review(state, *, provider_id, repository, expected_head, branch_id, expected_tip,
                          report_id, expected_previous, reviewer, authorization, reason,
                          review_status, recorded_at, verifier, decision_path=None, superseded_by=None):
    m, branch = _report_target(state, provider_id, repository, expected_head, branch_id, expected_tip, recorded_at)
    proposals, reviews = _report_records(state)
    p = proposals.get(report_id)
    require(p is not None and p["branch_id"] == branch_id and p["expected_tip"] == expected_tip, "review target mismatch")
    chain = reviews.get(report_id, [])
    require(expected_previous == (chain[-1]["id"] if chain else None), "stale review")
    if review_status == "accepted":
        require(branch["tip"] == expected_tip, "stale report cannot be accepted")
        row = inspect_library_record(state, expected_head, recorded_at, branch_id)
        require(row["current_presence"] == "present" and row["freshness"] == "fresh" and
                row["identity_state"] == "observed", "report target unresolved")
        claim = next(c for c in row["reports"] if c["proposal"]["id"] == report_id)
        require(not claim["uncertainty"], "report requires reconciliation before acceptance")
        require(bool(p["evidence"]) and not p["limitations"] and any(e["revision"] == expected_tip for e in p["evidence"]),
                "report evidence incomplete")
    result = deepcopy(state)
    rid = allocate("report", result)
    payload = {"schema_version": 1, "id": rid, "repository_id": m["id"], "branch_id": branch_id,
               "record_type": "review", "expected_head": expected_head, "expected_tip": expected_tip,
               "report_id": report_id, "previous_review_id": expected_previous, "reviewer": reviewer,
               "authorization": authorization, "authority": "Approver", "reason": reason,
               "review_status": review_status, "reviewed_at": recorded_at,
               "decision_path": decision_path, "superseded_by": superseded_by}
    payload["authority_reference"] = require_authority(verifier, operation="review_report", manifest=m,
               actor=reviewer, authorization=authorization, expected_head=expected_head,
               branch_id=branch_id, expected_tip=expected_tip, recorded_at=recorded_at,
               payload={k: v for k,v in payload.items() if k != "id"})
    result["reports/proposals/" + rid + ".json"] = payload
    validate(result)
    return result

def report_projection(state, generated_at):
    proposals, reviews = _report_records(state)
    grouped = {}
    latest = max((o for _,o in entries(state, "observations/runs/")), key=lambda o: instant(o["recorded_at"]), default=None)
    for p in proposals.values():
        chain = reviews.get(p["id"], [])
        last = chain[-1] if chain else None
        status = last["review_status"] if last else "pending"
        row = state["branches/records/" + p["branch_id"] + ".json"]
        gaps = []
        if p["expected_tip"] != row["tip"] or row["presence"] != "present" or row["identity_state"] != "observed" or latest is None or latest["refs"].get(row["name"]) != row["tip"]:
            gaps.append("target_changed_or_unresolved")
        if p["limitations"] or not p["evidence"] or not any(e["revision"] == p["expected_tip"] for e in p["evidence"]):
            gaps.append("evidence_incomplete")
        if (instant(generated_at) - instant(p["submitted_at"])).total_seconds() >= 604800:
            gaps.append("report_stale")
        if status in ("pending", "unresolved", "accepted") and p["proposed_field"] in ("purpose", "activity", "completion", "membership"):
            others = [q for q in proposals.values() if q["id"] != p["id"] and
                      (q["branch_id"], q["expected_tip"], q["proposed_field"]) ==
                      (p["branch_id"], p["expected_tip"], p["proposed_field"]) and q["proposed_value"] != p["proposed_value"]
                      and (not reviews.get(q["id"]) or reviews[q["id"]][-1]["review_status"] in ("unresolved", "accepted"))]
            if others:
                gaps.append("conflicting_claims")
        grouped.setdefault(p["branch_id"], []).append({"proposal": deepcopy(p),
              "proposal_path": "reports/proposals/" + p["id"] + ".json",
              "review_paths": ["reports/proposals/" + e["id"] + ".json" for e in chain],
              "recorded_status": status, "effective_status": "unresolved" if gaps and status in ("pending", "unresolved", "accepted") else status,
              "uncertainty": gaps, "authority_status": "externally_attested_not_authenticated_here"})
    for claims in grouped.values():
        claims.sort(key=lambda c: (instant(c["proposal"]["submitted_at"]), c["proposal"]["id"]))
    return grouped

CLASSIFICATION_FIELDS = ("purpose", "disposition", "historical_role", "activity",
                         "completion", "integration", "restrictions")
LIFECYCLE_KINDS = ("classification", "retirement", "reinstatement", "correction")
DEPENDENCY_CHECKS = ("open_pull_requests", "unmerged_work", "branch_relationships",
                     "workflow_automation", "scripts", "configuration", "documentation",
                     "deployment", "provider_side_effects")

def classifications(record):
    return {k: record[k] for k in CLASSIFICATION_FIELDS}

def lifecycle_events(state, branch_id):
    return sorted((e for _, e in entries(state, "history/events/") if e["branch_id"] == branch_id
                   and e["kind"] in LIFECYCLE_KINDS), key=lambda e: (instant(e["recorded_at"]), e["id"]))

def _check_review(review, tip, tree, when):
    require(review is not None and review["tip"] == tip and review["tree"] == tree,
            "retirement requires revision-bound dependency review")
    require(instant(review["recorded_at"]) <= when and review["coverage"] == "complete"
            and not review["limitations"], "dependency review incomplete")
    require(set(review["checks"]) == set(DEPENDENCY_CHECKS) and
            all(v["outcome"] == "clear" and _nonblank(v["reference"]) for v in review["checks"].values()),
            "unresolved dependency or unmerged work")

def validate_lifecycle(state, records, observations):
    m = state["manifest.json"]
    memberships = {d["id"]: d for _, d in entries(state, "workspace/memberships/")}
    for bid, row in records.items():
        events = lifecycle_events(state, bid)
        previous = None
        retired = None
        known = {}
        for e in events:
            when = instant(e["recorded_at"])
            receipt = observations[e["observation_id"]]
            eligible = [o for o in observations.values() if instant(o["recorded_at"]) <= when]
            require(bool(eligible) and max(eligible, key=lambda o: instant(o["recorded_at"]))["id"] == receipt["id"],
                    "lifecycle decision does not reference latest observation at decision time")
            require(e["before"] == e["after"] and e["before"]["presence"] == "present"
                    and receipt["refs"].get(e["before"]["name"]) == e["before"]["tip"],
                    "lifecycle decision changes or contradicts observed ref")
            require(e["before"]["name"] == row["name"] and when >= instant(row["first_seen"]), "lifecycle identity mismatch")
            observed_events = [o for _, o in entries(state, "history/events/")
                               if o["branch_id"] == bid and o["kind"] in ("discovered", "tip_changed", "absent")
                               and instant(o["recorded_at"]) <= when]
            latest_fact = max(observed_events, key=lambda o: instant(o["recorded_at"]), default=None)
            require(latest_fact is not None and latest_fact["after"] == e["before"]
                    and row["identity_state"] == "observed", "lifecycle event targets unresolved or absent lineage")
            require(not row["system_branch"], "canonical system branch excluded from lifecycle decisions")
            require(previous is None or when > instant(previous["recorded_at"]), "lifecycle time must advance")
            require(e["previous_lifecycle_id"] == (previous["id"] if previous else None), "lifecycle ancestry mismatch")
            require(previous is None or e["before_classification"] == previous["after_classification"], "lifecycle chain mismatch")
            require(all(_nonblank(e[k]) for k in ("actor", "authorization", "reason")) and bool(e["evidence"]), "decision provenance required")
            _check_evidence(e["evidence"], when, e["before"]["tip"])
            require(e["occurred_at"] is None or instant(e["occurred_at"]) <= when, "event occurrence postdates recording")
            before, after = e["before_classification"], e["after_classification"]
            require(before != after or e["kind"] == "correction", "empty lifecycle change")
            protected = e["before"]["name"] in ("A.R.C.H", m["default_branch"])
            if e["kind"] == "retirement":
                require(not protected and before["disposition"] != "Retired" and after["disposition"] == "Retired", "invalid retirement")
                require(receipt["coverage"] == "complete", "retirement requires complete observation")
                _check_review(e["dependency_review"], e["before"]["tip"], e["tree"], when)
                require(instant(e["dependency_review"]["recorded_at"]) >= instant(receipt["recorded_at"]), "dependency review predates observation")
                require(_nonblank(e["preservation_plan"]), "preservation plan required")
                member = memberships.get(e["workspace_membership_id"])
                require(member is not None and member["branch_id"] == bid and member["state"] == "Not Participating"
                        and member.get("basis") == "withdrawn" and member["recorded_at"] == e["recorded_at"]
                        and member.get("expected_head") == e["expected_head"] and member.get("expected_tip") == e["before"]["tip"]
                        and member["authorization"] == e["authorization"], "retirement requires reconciled workspace withdrawal")
                require(e["replacement_branch_id"] is None or (e["replacement_branch_id"] in records and e["replacement_branch_id"] != bid), "invalid replacement")
                require(e["retirement_id"] is None and e["corrects"] is None, "invalid retirement links")
                retired = e
            elif e["kind"] == "reinstatement":
                require(not protected and before["disposition"] == "Retired" and after["disposition"] in ("Active", "Legacy"), "invalid reinstatement")
                require(retired is not None and e["retirement_id"] == retired["id"], "reinstatement requires recorded retirement")
                require(e["corrects"] is None, "invalid reinstatement correction")
                retired = None
            else:
                require(before["disposition"] != "Retired" or after["disposition"] == "Retired", "retired branch requires reinstatement")
                require(after["disposition"] != "Retired" or before["disposition"] == "Retired", "retirement requires explicit transition")
                require(e["retirement_id"] is None, "invalid retirement reference")
                if e["kind"] == "correction":
                    require(e["corrects"] in known, "correction requires earlier lifecycle event")
                else:
                    require(e["corrects"] is None, "unexpected correction reference")
            if e["kind"] != "retirement":
                require(all(e[k] is None for k in ("dependency_review", "preservation_plan", "workspace_membership_id", "replacement_branch_id", "lessons")),
                        "retirement-only context outside retirement")
            previous = e
            known[e["id"]] = e
        if previous:
            require(classifications(row) == previous["after_classification"], "canonical classification contradicts lifecycle history")
        # An accepted participation decision after retirement requires a prior
        # reinstatement. Keep older participating decisions as history.
        for member in memberships.values():
            if member["branch_id"] != bid or member["state"] != "Participating":
                continue
            prior = [e for e in events if instant(e["recorded_at"]) <= instant(member["recorded_at"])]
            require(not prior or prior[-1]["after_classification"]["disposition"] != "Retired",
                    "participation while retired")

def prepare_lifecycle_decision(state, *, provider_id, repository, expected_head,
                               branch_id, expected_tip, expected_tree, expected_previous,
                               kind, changes, actor, authorization, reason, evidence,
                               recorded_at, occurred_at=None, dependency_review=None,
                               preservation_plan=None, replacement_branch_id=None,
                               lessons=None, corrects=None, retirement_id=None,
                               expected_membership=None, stale_after_seconds=604800):
    """Stage authorized metadata decisions; never perform a provider ref operation.

    Approval and dependency references are external claims, not credentials or
    independently verified host facts. Isolated publication verifies tip/tree.
    """
    validate(state)
    m = state["manifest.json"]
    require(type(provider_id) is int and provider_id == m["provider_id"] and repository == m["repository"], "repository identity mismatch")
    require(sha(expected_head) and sha(expected_tip) and sha(expected_tree) and ident(branch_id, "br"), "invalid lifecycle target")
    require(kind in LIFECYCLE_KINDS, "unsupported lifecycle operation")
    require(type(changes) is dict and bool(changes) and set(changes) <= set(CLASSIFICATION_FIELDS), "invalid classification changes")
    require(all(_nonblank(x) for x in (actor, authorization, reason)), "explicit authority provenance required")
    when = instant(recorded_at)
    require(all(when > instant(e["recorded_at"]) for _, e in entries(state, "history/events/") if e["kind"] in LIFECYCLE_KINDS),
            "decision predates existing lifecycle history")
    require(all(when >= instant(d["recorded_at"]) for _, d in entries(state, "workspace/memberships/")), "decision predates workspace history")
    row = inspect_library_record(state, expected_head, recorded_at, branch_id, stale_after_seconds)
    require(row["tip"] == expected_tip and row["current_presence"] == "present" and row["freshness"] == "fresh"
            and row["identity_state"] == "observed", "lifecycle target unresolved or stale")
    require(not row["system_branch"], "canonical system branch excluded from lifecycle decisions")
    history = lifecycle_events(state, branch_id)
    require(expected_previous == (history[-1]["id"] if history else None), "stale lifecycle decision")
    result = deepcopy(state)
    member_id = None
    if kind == "retirement":
        require(row["name"] not in ("A.R.C.H", m["default_branch"]), "protected branch")
        # Explicit withdrawal is scoped to this decision, not an inferred release.
        result = prepare_workspace_decision(result, provider_id=provider_id, repository=repository,
                     expected_head=expected_head, branch_id=branch_id, expected_tip=expected_tip,
                     expected_previous=expected_membership, membership="Not Participating",
                     scopes=[], actor=actor, authorization=authorization, reason=reason,
                     evidence=[{"source": actor, "reference": authorization, "revision": expected_head,
                                "kind": "owner_declaration", "recorded_at": recorded_at}],
                     recorded_at=recorded_at, basis="withdrawn", stale_after_seconds=stale_after_seconds)
        member_id = latest_memberships(result)[branch_id]["id"]
    else:
        require(expected_membership is None, "unexpected membership change")
    current = result[row["record_path"]]
    before = classifications(current)
    after = {**before, **deepcopy(changes)}
    current.update(after)
    eid = allocate("evt", result)
    ref = {k: row[k] for k in ("name", "tip", "presence")}
    event = {"schema_version": 1, "id": eid, "repository_id": m["id"], "branch_id": branch_id,
             "observation_id": row["last_observation"], "kind": kind, "recorded_at": recorded_at,
             "before": ref, "after": deepcopy(ref), "actor": actor, "authorization": authorization,
             "reason": reason, "expected_head": expected_head, "tree": expected_tree, "occurred_at": occurred_at,
             "before_classification": before, "after_classification": after,
             "previous_lifecycle_id": expected_previous, "corrects": corrects, "retirement_id": retirement_id,
             "workspace_membership_id": member_id, "dependency_review": deepcopy(dependency_review),
             "preservation_plan": preservation_plan, "replacement_branch_id": replacement_branch_id,
             "lessons": lessons, "evidence": deepcopy(evidence)}
    result["history/events/" + eid + ".json"] = event
    validate(result)
    return result


def dependency_analysis(state, source_head, generated_at, branch_id, *, pull_requests=None,
                        git_evidence=None):
    """Advisory analysis of normalized read-only evidence, not retirement clearance.

    All provider inputs are source claims until verified by the caller. Missing
    inputs or finite source scans never establish exhaustive dependency absence.
    """
    row = inspect_library_record(state, source_head, generated_at, branch_id)
    m = state["manifest.json"]
    checks = {k: {"coverage": "unavailable", "findings": [], "limitations": ["not collected"]}
              for k in DEPENDENCY_CHECKS}
    def signal(category, kind, source, reference, fact, confidence, recorded_at):
        checks[category]["findings"].append({"kind": kind, "source": source, "reference": reference,
                     "fact": fact, "confidence": confidence, "recorded_at": recorded_at,
                     "branch_id": branch_id, "tip": row["tip"]})
    def binding(data):
        require(type(data) is dict and data.get("provider_id") == m["provider_id"] and
                type(data.get("provider_id")) is int and data.get("repository") == m["repository"]
                and data.get("tip") == row["tip"] and data.get("source_head") == source_head,
                "dependency evidence target mismatch")
        require(instant(data.get("recorded_at")) <= instant(generated_at), "dependency evidence postdates evaluation")
    if pull_requests is not None:
        binding(pull_requests)
        require(pull_requests.get("coverage") in ("complete", "partial") and type(pull_requests.get("items")) is list
                and type(pull_requests.get("limitations")) is list and
                (pull_requests["coverage"] == "partial") == bool(pull_requests["limitations"]), "invalid PR coverage")
        checks["open_pull_requests"] = {"coverage": pull_requests["coverage"], "findings": [],
                                       "limitations": deepcopy(pull_requests["limitations"])}
        seen = set()
        for pr in pull_requests["items"]:
            require(type(pr) is dict and set(pr) == {"number", "base", "head", "base_repository_id", "head_repository_id", "state", "reference"}
                    and type(pr["number"]) is int and pr["number"] > 0 and pr["number"] not in seen
                    and pr["state"] == "open" and _nonblank(pr["reference"]), "invalid PR evidence")
            seen.add(pr["number"])
            branch_name(pr["base"]); branch_name(pr["head"])
            require(all(type(pr[k]) is int and pr[k] > 0 for k in ("base_repository_id", "head_repository_id")), "invalid PR repository identity")
            roles = [side for side in ("base", "head") if pr[side + "_repository_id"] == m["provider_id"] and pr[side] == row["name"]]
            if roles:
                signal("open_pull_requests", "provider_reference_claim", "github:pulls", pr["reference"],
                       "Open PR #" + str(pr["number"]) + " references target as " + "/".join(roles), "reported", pull_requests["recorded_at"])
    if git_evidence is not None:
        binding(git_evidence)
        require(sha(git_evidence.get("comparison_head")) and type(git_evidence.get("unmerged_count")) in (int, type(None))
                and (git_evidence["unmerged_count"] is None or git_evidence["unmerged_count"] >= 0)
                and type(git_evidence.get("matches")) is list and type(git_evidence.get("limitations")) is list, "invalid Git evidence")
        checks["unmerged_work"] = {"coverage": "partial", "findings": [],
                                   "limitations": ["comparison to one pinned commit only"]}
        if git_evidence["unmerged_count"] is not None:
            signal("unmerged_work", "git_comparison_claim", "git:rev-list", git_evidence["comparison_head"],
                   str(git_evidence["unmerged_count"]) + " commits not reachable from comparison head", "reported", git_evidence["recorded_at"])
        for category in ("workflow_automation", "scripts", "configuration", "documentation", "deployment"):
            checks[category] = {"coverage": "partial", "findings": [], "limitations":
                                ["one pinned comparison tree; literal references only"] + deepcopy(git_evidence["limitations"])}
        for match in git_evidence["matches"]:
            require(type(match) is dict and set(match) == {"category", "path", "line"} and
                    match["category"] in ("workflow_automation", "scripts", "configuration", "documentation", "deployment")
                    and _nonblank(match["path"]) and type(match["line"]) is int and match["line"] > 0, "invalid source match")
            signal(match["category"], "possible_literal_reference", "git:tree",
                   git_evidence["comparison_head"] + ":" + match["path"] + ":" + str(match["line"]),
                   "Literal target name found; semantics not verified", "possible", git_evidence["recorded_at"])
    checks["branch_relationships"] = {"coverage": "partial", "findings": [], "limitations": ["recorded scope and lifecycle relationships only"]}
    view = workspace_view(state, source_head, generated_at)
    for group in ("participating", "not_participating", "unresolved"):
        for entry in view[group]:
            for scope in entry["scopes"]:
                for relation in scope.get("relationships", []):
                    if branch_id in (entry["branch_id"], relation["branch_id"]):
                        signal("branch_relationships", "declared_relationship", "workspace:scope", scope["path"],
                               relation["kind"] + ": " + entry["branch_id"] + " -> " + relation["branch_id"],
                               "reported", relation["evidence"]["recorded_at"])
    for _, event in entries(state, "history/events/"):
        if event["kind"] == "retirement" and event.get("replacement_branch_id") and branch_id in (event["branch_id"], event["replacement_branch_id"]):
            signal("branch_relationships", "recorded_replacement", "lifecycle:event",
                   "history/events/" + event["id"] + ".json", event["branch_id"] + " replaced by " + event["replacement_branch_id"],
                   "reported", event["recorded_at"])
    attention = [{"kind": label, "source": "canonical_library", "reference": row["record_path"],
                  "recorded_at": row["observation_recorded_at"], "confidence": "advisory"} for label in row["attention"]]
    for claim in row["reports"]:
        if claim["effective_status"] in ("pending", "unresolved"):
            attention.append({"kind": "reported_" + claim["proposal"]["proposed_field"], "source": "report_claim",
                              "reference": claim["proposal_path"], "recorded_at": claim["proposal"]["submitted_at"],
                              "confidence": claim["proposal"]["confidence"]})
    return {"repository": m["repository"], "branch_id": branch_id, "tip": row["tip"],
            "source_head": source_head, "generated_at": generated_at, "coverage": "partial",
            "checks": checks, "attention": attention, "advisory_only": True,
            "retirement_clearance": False, "recommendation": "Inspect cited evidence and unresolved checks; no operation authorized."}

def collect_open_pr_pages(fetch_page, *, manifest, source_head, tip, recorded_at, max_pages=100):
    """Read-only callback returns (normalized list, has_next). No implicit coverage."""
    require(callable(fetch_page) and type(max_pages) is int and 0 < max_pages <= 10000, "invalid PR collector")
    require(sha(source_head) and sha(tip), "revision required")
    instant(recorded_at)
    items, seen, limitations = [], set(), []
    for page in range(1, max_pages + 1):
        try:
            batch, more = fetch_page(page)
            require(type(batch) is list and type(more) is bool and (not more or bool(batch)), "invalid page")
            local = set()
            for pr in batch:
                require(type(pr) is dict and set(pr) == {"number", "base", "head", "base_repository_id", "head_repository_id", "state", "reference"}
                        and type(pr["number"]) is int and pr["number"] > 0 and pr["number"] not in seen and pr["number"] not in local
                        and pr["state"] == "open" and _nonblank(pr["reference"])
                        and all(type(pr[k]) is int and pr[k] > 0 for k in ("base_repository_id", "head_repository_id")), "duplicate or invalid PR")
                branch_name(pr["base"]); branch_name(pr["head"])
                local.add(pr["number"])
            items.extend(deepcopy(batch)); seen.update(local)
            if not more:
                break
        except Exception:
            limitations.append("PR page unavailable or invalid: " + str(page))
            break
    else:
        limitations.append("PR page bound reached")
    return {"provider_id": manifest["provider_id"], "repository": manifest["repository"],
            "source_head": source_head, "tip": tip, "recorded_at": recorded_at,
            "coverage": "partial" if limitations else "complete", "limitations": limitations, "items": items}

def historical_context(state, source_head, generated_at, *, query="", limit=100):
    """Find recorded history without fetching, restoring or executing old code."""
    result = search_library(state, source_head, generated_at, query=query, limit=limit)
    return {**result, "advisory_only": True, "source_reachability": "unverified",
            "historical_evidence_is_not_current_authority": True}

def latest_memberships(state):
    result = {}
    for _, member in entries(state, "workspace/memberships/"):
        prev = result.get(member["branch_id"])
        if prev is None or instant(prev["recorded_at"]) < instant(member["recorded_at"]):
            result[member["branch_id"]] = member
    return result

def prepare_workspace_decision(state, *, provider_id, repository, expected_head, branch_id,
                               expected_tip, expected_previous, membership, scopes,
                               actor, authorization, reason, evidence, recorded_at, basis=None,
                               stale_after_seconds=604800):
    """Stage append-only scope and decision records, never authenticate authority.

    Caller independently verifies owner/delegate approval for this exact input,
    repository, source head, branch tip and decision. No report is auto-accepted.
    """
    validate(state)
    m = state["manifest.json"]
    require(type(provider_id) is int and provider_id == m["provider_id"] and repository == m["repository"], "repository identity mismatch")
    require(sha(expected_head) and sha(expected_tip) and ident(branch_id, "br"), "invalid target")
    require(membership in ("Participating", "Not Participating", "Unresolved"), "invalid membership")
    require(all(_nonblank(x) for x in (actor, authorization, reason)), "explicit decision provenance required")
    if basis is None:
        basis = {"Participating": "current_work", "Unresolved": "uncertainty"}.get(membership)
    require(basis in ("current_work", "uncertainty", "released", "withdrawn", "excluded"), "explicit exclusion basis required")
    require(type(scopes) is list and type(evidence) is list, "invalid decision input")
    when = instant(recorded_at)
    require(all(when >= instant(d["recorded_at"]) for _, d in entries(state, "workspace/memberships/")), "decision predates existing workspace history")
    library = repository_library(state, expected_head, recorded_at, stale_after_seconds)
    row = next((r for r in library["branches"] if r["id"] == branch_id), None)
    require(row is not None and row["tip"] == expected_tip, "branch identity or tip drift")
    old = latest_memberships(state).get(branch_id)
    require(expected_previous == (old["id"] if old else None), "stale prior membership")
    require(old is None or when > instant(old["recorded_at"]), "decision time must advance")
    result = deepcopy(state)
    selected = []
    # Existing scope IDs retain exact history; new scopes are immutable records.
    for item in scopes:
        if isinstance(item, str):
            scope = result.get("workspace/scopes/" + item + ".json")
            require(scope is not None and scope["branch_id"] == branch_id, "foreign scope")
            selected.append(item)
        else:
            require(type(item) is dict and set(item) == (WORK_SCOPE_FIELDS - {"recorded_at"}) | {"base", "head", "description", "release_condition"}, "invalid scope input")
            sid = allocate("scope", result)
            scope = {**deepcopy(item), "schema_version": 1, "id": sid, "repository_id": m["id"],
                     "branch_id": branch_id, "recorded_at": recorded_at}
            result["workspace/scopes/" + sid + ".json"] = scope
            selected.append(sid)
    mid = allocate("mem", result)
    decision = {"schema_version": 1, "id": mid, "repository_id": m["id"], "workspace_id": m["workspace_id"],
                "branch_id": branch_id, "state": membership, "decision_status": "accepted",
                "authorization": authorization, "scope_ids": selected, "recorded_at": recorded_at,
                "actor": actor, "reason": reason, "expected_head": expected_head, "expected_tip": expected_tip,
                "previous_membership_id": expected_previous, "evidence": deepcopy(evidence), "basis": basis}
    result["workspace/memberships/" + mid + ".json"] = decision
    validate(result)
    if membership == "Participating":
        projected = _workspace_projection(result, library)
        require(any(r["branch_id"] == branch_id for r in projected["participating"]), "participation unresolved or ineligible")
    return result

def _workspace_projection(state, library):
    members = latest_memberships(state)
    scopes = {r["id"]: r for _, r in entries(state, "workspace/scopes/")}
    when = instant(library["generated_at"])
    groups = {"participating": [], "not_participating": [], "unresolved": []}
    for row in library["branches"]:
        bid = row["id"]
        decision = members.get(bid)
        selected = [deepcopy(scopes[s]) for s in decision["scope_ids"]] if decision else []
        recorded = decision["state"] if decision else "Unresolved"
        effective = recorded
        gaps = []
        if not decision or not _extended(decision, WORKSPACE_DECISION_FIELDS):
            gaps.append("membership_not_evidenced")
        elif instant(decision["recorded_at"]) > when:
            gaps.append("decision_postdates_view")
        if decision and _extended(decision, WORKSPACE_DECISION_FIELDS):
            if decision["expected_tip"] != row["tip"]:
                gaps.append("decision_tip_changed")
            if row["current_presence"] != "present" or row["freshness"] != "fresh":
                gaps.append("current_ref_unverified")
            conditions = {}
            for s in selected:
                conditions.setdefault((s["base"], s["head"]), set()).add(s["release_condition"])
            if any(len(v) > 1 for v in conditions.values()):
                gaps.append("conflicting_scope_release_conditions")
        if recorded == "Participating":
            if row["disposition"] == "Retired":
                gaps.append("retired_requires_reinstatement")
            if row["system_branch"]:
                gaps.append("system_branch_not_project_work")
            if row["identity_state"] == "unresolved":
                gaps.append("identity_unresolved")
            current_scopes = [s for s in selected if _extended(s, WORK_SCOPE_FIELDS)
                              and instant(s["recorded_at"]) <= when and s["head"] == row["tip"]
                              and s["release_condition"] in ("Unreleased", "Mixed")]
            if not current_scopes:
                gaps.append("no_current_evidenced_unreleased_scope")

        if gaps:
            effective = "Unresolved"
        decision_path = "workspace/memberships/" + decision["id"] + ".json" if decision else None
        item = {"branch_id": bid, "name": row["name"], "record_path": row["record_path"],
                "tip": row["tip"], "purpose": row["purpose"], "activity": row["activity"],
                "completion": row["completion"], "disposition": row["disposition"],
                "integration": row["integration"], "current_presence": row["current_presence"],
                "freshness": row["freshness"], "recorded_membership": recorded,
                "effective_membership": effective, "uncertainty": gaps,
                "decision_path": decision_path, "decision": deepcopy(decision),
                "scopes": [{**s, "path": "workspace/scopes/" + s["id"] + ".json"} for s in selected],
                "observation_path": row["observation_path"],
                "membership_history": ["workspace/memberships/" + d["id"] + ".json" for _, d in
                    sorted(entries(state, "workspace/memberships/"), key=lambda p: (instant(p[1]["recorded_at"]), p[1]["id"]))
                    if d["branch_id"] == bid],
                "authority_status": "external_verification_required", "reports": deepcopy(row["reports"])}
        groups[{"Participating": "participating", "Not Participating": "not_participating", "Unresolved": "unresolved"}[effective]].append(item)
    return {**{k: deepcopy(library[k]) for k in ("repository", "repository_id", "source_head", "generated_at",
                     "canonical_digest", "coverage", "freshness", "stale_after_seconds", "observation_id",
                     "last_observed_at", "observation_source", "observation_path", "limitations")},
            "view_version": 1, "workspace_id": state["manifest.json"]["workspace_id"],
            **groups, "counts": {k: len(v) for k, v in groups.items()},
            "dependency_coverage": "recorded_scope_relationships_only"}

def workspace_view(state, source_head, generated_at, stale_after_seconds=604800):
    return _workspace_projection(state, repository_library(state, source_head, generated_at, stale_after_seconds))

def route_workspace(state, source_head, generated_at, *, query="", include_unresolved=False, limit=100,
                    stale_after_seconds=604800):
    """Advisory route to current scope context; never grants authority."""
    require(type(query) is str and type(include_unresolved) is bool and type(limit) is int and 1 <= limit <= 1000, "invalid route request")
    view = workspace_view(state, source_head, generated_at, stale_after_seconds)
    terms = query.casefold().split()
    candidates = view["participating"] + (view["unresolved"] if include_unresolved else [])
    matched = []
    for row in candidates:
        values = [row["name"], row["branch_id"], row["purpose"], row["activity"]]
        for scope in row["scopes"]:
            values.extend([scope["description"], scope["head"], scope["base"]])
            values.extend(scope.get("blockers", []))
            values.append(scope.get("next_context") or "")
        for claim in row["reports"]:
            values.extend(claim["proposal"][k] for k in ("proposed_field", "proposed_value", "reason"))
        if all(t in "\n".join(values).casefold() for t in terms):
            matched.append(row)
    historical = search_library(state, source_head, generated_at, query=query, limit=limit,
                                stale_after_seconds=stale_after_seconds)
    return {"advisory_only": True, "coverage": view["coverage"], "match_count": len(matched),
            "branches": matched[:limit], "library_matches": historical["branches"],
            "library_match_count": historical["match_count"]}

def render_workspace(view):
    lines = ["# Workspace Branch Coordination", "", "Derived navigation; one current unreleased workspace per repository.",
             "", "[Repository Branch Library](REPOSITORY-OVERVIEW.md) · [Machine-readable workspace](workspace-index.json)",
             "", "Source head: " + view["source_head"], "", "Generated: " + markdown_literal(view["generated_at"]),
             "", "Coverage: " + view["coverage"] + " | Freshness: " + view["freshness"],
             "", "Recorded acceptance references are not independently authenticated. Integration is not release. Relationships are recorded claims, not an exhaustive dependency scan.", ""]
    for group, title in (("participating", "Supported participating decisions"), ("not_participating", "Recorded exclusions"), ("unresolved", "Unresolved or requiring reconciliation")):
        lines += ["## " + title + " (" + str(view["counts"][group]) + ")", ""]
        for row in view[group]:
            lines += ["- [" + markdown_literal(row["name"]) + "](../" + row["record_path"] + ") — " + row["effective_membership"] +
                      "; recorded membership " + row["recorded_membership"] + "; " + markdown_literal(row["activity"]) + "; " + row["current_presence"]]
            if row["decision_path"]:
                lines.append("  - [Latest decision](../" + row["decision_path"] + ") · basis " + markdown_literal(row["decision"].get("basis", "legacy/unverified")))
            if row["uncertainty"]:
                lines.append("  - Uncertainty: " + ", ".join(row["uncertainty"]))
            for claim in row["reports"]:
                lines.append("  - [Report](../" + claim["proposal_path"] + "): " + markdown_literal(claim["proposal"]["proposed_value"]) + " — " + claim["effective_status"] + " (source claim)")
            for scope in row["scopes"]:
                lines.append("  - [Scope](../" + scope["path"] + "): " + markdown_literal(scope["description"]) +
                             "; work " + markdown_literal(scope.get("work_condition", "Unknown")) +
                             "; integration " + markdown_literal(scope.get("integration", "Unknown")) +
                             "; release " + markdown_literal(scope["release_condition"]) + "; revision " + scope["head"])
                for blocker in scope.get("blockers", []):
                    lines.append("    - Recorded blocker: " + markdown_literal(blocker))
                if scope.get("next_context"):
                    lines.append("    - Next context: " + markdown_literal(scope["next_context"]))
                for relation in scope.get("relationships", []):
                    lines.append("    - Recorded " + relation["kind"] + ": [branch](../branches/records/" + relation["branch_id"] + ".json)")
        if not view[group]:
            lines.append("None recorded.")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def check_workspace_views(state, source_head, as_of, stored_index, stored_markdown,
                          stale_after_seconds=604800):
    current = workspace_view(state, source_head, as_of, stale_after_seconds)
    result = {"integrity": "invalid", "coverage": current["coverage"],
              "freshness": current["freshness"], "regeneration_required": True}
    if stored_index is None or stored_markdown is None:
        result["integrity"] = "missing"
        return result
    if type(stored_index) is not dict or type(stored_markdown) is not str:
        return result
    try:
        if instant(stored_index.get("generated_at")) > instant(as_of):
            return result
        if stored_index.get("source_head") != source_head or stored_index.get("canonical_digest") != current["canonical_digest"]:
            result["integrity"] = "outdated"
            return result
        expected = workspace_view(state, source_head, stored_index["generated_at"], stale_after_seconds)
        if json_text(stored_index) != json_text(expected) or stored_markdown != render_workspace(expected):
            return result
    except (TypeError, ValueError, OverflowError):
        return result
    result["integrity"] = "valid"
    result["regeneration_required"] = any(expected[k] != current[k] for k in ("freshness", "participating", "not_participating", "unresolved"))
    return result

def generate_views(state, source_head, generated_at):
    library = repository_library(state, source_head, generated_at)
    workspace = _workspace_projection(state, library)
    return {"views/branch-index.json": json_text(library),
            "views/workspace-index.json": json_text(workspace),
            "views/REPOSITORY-OVERVIEW.md": render_repository_library(library),
            "views/WORKSPACE.md": render_workspace(workspace)}

def prepare_files(state, source_head, generated_at):
    """Serialize an atomic candidate; never write or delete any files or refs."""
    views = generate_views(state, source_head, generated_at)
    return {**{p: json_text(v) for p, v in state.items()}, **views}

# Exact consumer tree allowlist; development records and workflows never ship.
PACKAGE_PATHS = frozenset(("README.md", "AGENTS.md", "LICENSE", "tools/README.md", "tools/arch_core.py", "tools/arch_storage.py")) | SCHEMA_PATHS
LICENSE_BLOB = "90abd0e6c64a135f42451762337a397bf27f4862"

def git_blob_sha(text):
    data = text.encode("utf-8")
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()

def prepare_installation(provider_id, repository, default_branch, default_head,
                         source_revision, snapshot, package_files, source_blobs, recorded_at):
    """Stage a fresh consumer tree without creating a ref or claiming installation.

    Source content and source_blobs must be obtained from the independently pinned
    distribution commit by the authorized caller. A source digest alone is not
    proof of authority or source provenance. The consumer default head is only
    the bootstrap parent; no A.R.C.H head exists until publication.
    """
    require(sha(default_head), "expected consumer default head required")
    require(isinstance(snapshot, dict) and snapshot.get("coverage") == "complete"
            and isinstance(snapshot.get("pages"), int) and not isinstance(snapshot["pages"], bool)
            and snapshot["pages"] > 0 and snapshot.get("limitations") == []
            and isinstance(snapshot.get("refs"), dict), "complete inventory required")
    for name, tip in snapshot["refs"].items():
        branch_name(name); require(sha(tip), "malformed ref")
        folded = name.casefold()
        require(folded != "a.r.c.h" and not folded.startswith("a.r.c.h/"), "canonical branch collision")
    require(snapshot["refs"].get(default_branch) == default_head, "default head drift")
    require(isinstance(package_files, dict) and isinstance(source_blobs, dict)
            and set(package_files) == PACKAGE_PATHS and set(source_blobs) == PACKAGE_PATHS,
            "unexpected or missing distribution files")
    for path, content in package_files.items():
        require(isinstance(content, str) and sha(source_blobs[path])
                and git_blob_sha(content) == source_blobs[path], "distribution digest mismatch")
    require(source_blobs["LICENSE"] == LICENSE_BLOB, "unexpected license")
    require(all(package_files[p] == content for p, content in schema_documents().items()), "schema package mismatch")
    state = initial_state(provider_id, repository, default_branch, source_revision, recorded_at)
    # Bootstrap does not invent the not-yet-created system ref or an observation
    # receipt tied to a nonexistent A.R.C.H head. Observe after verified readback.
    return {"expected_parent": default_head, "target_branch": "A.R.C.H",
            "files": {**package_files, **prepare_files(state, default_head, recorded_at)}}
