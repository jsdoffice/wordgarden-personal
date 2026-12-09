#!/usr/bin/env python3
"""Verify fixed news-audio parts and atomically assemble the one approved binary."""
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
import tempfile

BRANCH = "news-audio-build-20261209"
OUTPUT = "dist/audio/news-all-v1.m4a"
TOTAL_BYTES = 46_035_714
PART_BYTES = 4_000_000
PART_COUNT = 12
SHA256 = "86febd4e868499a055df6829ef0ad3cf99a7f4b4cd3a0c255aba53ed40e987c7"
GIT_SHA1 = "68e1a2421f0be6e30b98dd017cd44730841e8c27"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def regular(path):
    require(not path.is_symlink(), "symlinks are not allowed: " + path.name)
    require(stat.S_ISREG(path.stat().st_mode), "regular file required: " + path.name)


def assemble():
    root = Path.cwd().resolve()
    base = Path(__file__).resolve().parent
    require(base == root / ".audio-build", "run from the repository root")
    manifest_path = base / "manifest.json"
    regular(manifest_path)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    require(isinstance(manifest, dict), "manifest must be an object")
    expected = {"version": 1, "branch": BRANCH, "output": OUTPUT,
                "bytes": TOTAL_BYTES, "partBytes": PART_BYTES,
                "sha256": SHA256, "gitSha1": GIT_SHA1}
    for key, value in expected.items():
        require(type(manifest.get(key)) is type(value) and manifest[key] == value,
                "manifest field mismatch: " + key)
    parts = manifest.get("parts")
    require(isinstance(parts, list) and len(parts) == PART_COUNT, "part count mismatch")
    part_dir = base / "parts"
    require(part_dir.is_dir() and not part_dir.is_symlink(), "parts directory missing or invalid")
    names = ["part-%04d.bin" % (i + 1) for i in range(PART_COUNT)]
    require(set(path.name for path in part_dir.iterdir()) == set(names), "missing or unexpected part")
    for i, part in enumerate(parts):
        require(isinstance(part, dict) and part.get("file") == names[i], "part order or filename mismatch")
        size = PART_BYTES if i < PART_COUNT - 1 else TOTAL_BYTES - PART_BYTES * (PART_COUNT - 1)
        require(type(part.get("bytes")) is int and part["bytes"] == size, "part manifest length mismatch")
        digest = part.get("sha256")
        require(isinstance(digest, str) and len(digest) == 64
                and all(c in "0123456789abcdef" for c in digest), "invalid part hash")
        path = part_dir / names[i]
        regular(path)
        require(path.stat().st_size == size, "part length mismatch: " + names[i])
    for directory in [root / "dist", root / "dist" / "audio"]:
        require(not directory.is_symlink(), "output directory cannot be a symlink")
        require(not directory.exists() or directory.is_dir(), "output parent is not a directory")
        directory.mkdir(exist_ok=True)
    output = root / OUTPUT
    if output.exists() or output.is_symlink():
        regular(output)
    temporary = None
    try:
        fd, name = tempfile.mkstemp(prefix=".news-all-v1-", suffix=".tmp", dir=output.parent)
        temporary = Path(name)
        total, digest = 0, hashlib.sha256()
        git_digest = hashlib.sha1(b"blob " + str(TOTAL_BYTES).encode("ascii") + b"\0")
        with os.fdopen(fd, "wb") as target:
            for part in parts:
                count, part_digest = 0, hashlib.sha256()
                with (part_dir / part["file"]).open("rb") as source:
                    while True:
                        chunk = source.read(1_048_576)
                        if not chunk:
                            break
                        count += len(chunk)
                        total += len(chunk)
                        require(count <= part["bytes"] and total <= TOTAL_BYTES, "part grew during assembly")
                        part_digest.update(chunk)
                        digest.update(chunk)
                        git_digest.update(chunk)
                        target.write(chunk)
                require(count == part["bytes"], "part changed length: " + part["file"])
                require(part_digest.hexdigest() == part["sha256"], "part hash mismatch: " + part["file"])
            require(total == TOTAL_BYTES, "assembled length mismatch")
            require(digest.hexdigest() == SHA256, "assembled SHA256 mismatch")
            require(git_digest.hexdigest() == GIT_SHA1, "assembled Git SHA mismatch")
            target.flush()
            os.fsync(target.fileno())
        os.replace(temporary, output)
        temporary = None
        print(json.dumps({"status": "verified", "output": OUTPUT, "bytes": total,
                          "sha256": SHA256, "gitSha1": GIT_SHA1}, sort_keys=True))
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    try:
        assemble()
    except Exception as error:
        print("assembly failed: " + str(error), file=sys.stderr)
        sys.exit(1)
