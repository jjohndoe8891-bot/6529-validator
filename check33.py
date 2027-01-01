"""Check of PR 33: real processes, a stand-in validator and made-up lists.

Runs each case against the pull request's checker and against a copy with the
fix suggested in its first comment (scripts/check_release_download_fix.py).
"""
import copy, hashlib, json, pathlib, platform, subprocess, sys, tempfile

ROOT = pathlib.Path(__file__).resolve().parent
OLD, NEW = "1.4.0", "1.5.0"
DATA = bytes(range(256)) * 9000  # more than two blocks of 1 MiB
SUMS = b"made-up checksum list\n"


def entry(name, data):
    return {"name": name, "size": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def release(version, *files):
    return {"version": version, "commit": version[2] * 40, "software_id": version[2] * 64, "files": list(files)}


full_old = release(OLD, entry("SHA256SUMS", SUMS), entry("app.msi", DATA), entry("app.deb", DATA[:-1]))
BEFORE = {"sequence": 10, "releases": [full_old], "unsafe_versions": []}
AFTER = {
    "sequence": 11,
    "releases": [release(NEW, entry("SHA256SUMS", b"new\n"), entry("app.msi", b"new")), release(OLD, entry("SHA256SUMS", SUMS))],
    "unsafe_versions": [],
}


def changed(feed, edit):
    feed = copy.deepcopy(feed)
    edit(feed)
    return feed


def set_old(key, value):
    return lambda f: f["releases"][1].__setitem__(key, value)


# name, first list, second list or None, file name, local bytes or None, folder, expected start of the answer
CASES = [
    ("SHA256SUMS, release replaced", BEFORE, AFTER, "SHA256SUMS", None, "a", "HISTORICAL"),
    ("installer, release replaced during the check", BEFORE, AFTER, "app.msi", None, "a", "HISTORICAL"),
    ("installer, still the newest", BEFORE, BEFORE, "app.msi", None, "a", "FAIL"),
    ("installer, second list older", BEFORE, changed(AFTER, lambda f: f.update(sequence=9)), "app.msi", None, "a", "FAIL"),
    ("installer, commit changed", BEFORE, changed(AFTER, set_old("commit", "f" * 40)), "app.msi", None, "a", "FAIL"),
    ("installer, checksum list changed", BEFORE, changed(AFTER, set_old("files", [entry("SHA256SUMS", b"other")])), "app.msi", None, "a", "FAIL"),
    ("installer, version marked unsafe", BEFORE, changed(AFTER, lambda f: f["unsafe_versions"].append({"version": OLD})), "app.msi", None, "a", "FAIL"),
    ("installer, version gone from the list", BEFORE, changed(AFTER, lambda f: f["releases"].pop()), "app.msi", None, "a", "FAIL"),
    ("installer missing, but other files still listed", BEFORE, changed(AFTER, set_old("files", [entry("SHA256SUMS", SUMS), entry("app.deb", DATA[:-1])])), "app.msi", None, "a", "FAIL"),
    ("a name that never existed", BEFORE, AFTER, "app.exe", None, "a", "FAIL"),
    ("saved installer, right bytes", BEFORE, None, "app.msi", DATA, "a", "MATCH"),
    ("saved installer, folder with spaces and accents", BEFORE, None, "app.msi", DATA, "My Downloads \u00e9\u00fc", "MATCH"),
    ("saved installer, last byte changed", BEFORE, None, "app.msi", DATA[:-1] + b"!", "a", "FAIL"),
    ("saved installer, cut short", BEFORE, None, "app.msi", DATA[:-1], "a", "FAIL"),
]


def run(script, case):
    _, first, second, name, data, folder, _ = case
    with tempfile.TemporaryDirectory() as top:
        work = pathlib.Path(top) / folder
        work.mkdir()
        # "python update check --feed FILE ..." stands in for the validator: it prints the list
        (work / "update").write_text("import sys\nsys.stdout.write(open(sys.argv[sys.argv.index('--feed') + 1]).read())\n")
        (work / "before.json").write_text(json.dumps(first))
        args = ["--validator", sys.executable, "--feed", "before.json", "--version", OLD, "--name", name]
        if second is not None:
            (work / "after.json").write_text(json.dumps(second))
            args += ["--after-404", "after.json"]
        else:
            (work / "saved.bin").write_bytes(data)
            args += ["--copy", "saved.bin"]
        done = subprocess.run([sys.executable, "-I", "-B", str(script), *args], cwd=work, capture_output=True, text=True)
    said = (done.stdout + done.stderr).strip()
    got = said.split(":")[0] if done.returncode == 0 else "FAIL" if said.startswith("Verification failed") else "OTHER"
    return got, said


print("RESULT", platform.system(), "Python", platform.python_version())
own = subprocess.run([sys.executable, "-I", "-B", str(ROOT / "scripts/test_release_download.py")], capture_output=True, text=True)
print("RESULT own tests:", " ".join(own.stderr.split("\n")[-4:]).strip(), "exit", own.returncode)
bad = own.returncode
for label, script, wrong in (("pull request", "check_release_download.py", {CASES[1][0]}), ("with the fix", "check_release_download_fix.py", set())):
    off = set()
    for case in CASES:
        got, said = run(ROOT / "scripts" / script, case)
        if got != case[-1]:
            off.add(case[0])
            print(f"RESULT {label}: {case[0]}: expected {case[-1]}, got {got}: {said[:160]}")
    print(f"RESULT {label}: {len(CASES) - len(off)} of {len(CASES)} as expected")
    bad |= off != wrong
print("RESULT unexpected:", int(bool(bad)))
sys.exit(bool(bad))
