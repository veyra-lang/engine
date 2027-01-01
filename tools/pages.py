"""Rebuild one committed engine tree, compare the archives and optionally
prepare a local Pages commit. The user publishes the inspected commit.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args]).decode().strip()


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def checkout(source, folder, index):
    os.environ["GIT_INDEX_FILE"] = str(index)
    try:
        git("read-tree", source)
        git("checkout-index", "--all", "--prefix=" + folder.as_posix() + "/")
    finally:
        del os.environ["GIT_INDEX_FILE"]


def keep_game_routes(site, parent):
    # The downloadable archives include standalone games. The public site
    # keeps invitations and saves on the canonical Veyra game routes.
    for old, game in (("wheel", "mimo"), ("character", "kite-post")):
        path = old + "/index.html"
        target = "https://veyra-lang.github.io/veyra/games/" + game + "/"
        page = git("show", parent + ":" + path)
        require('<html lang="en" data-moved>' in page and f'href="{target}"' in page
                and "location.search+location.hash" in page, "Check public redirect " + path)
        (site / path).write_text(page + "\n", encoding="utf-8")
        require(git("hash-object", str(site / path)) == git("rev-parse", parent + ":" + path),
                "Redirect changed: " + path)


def stage(site, index):
    os.environ["GIT_INDEX_FILE"] = str(index)
    try:
        git("read-tree", "--empty")
        git("--work-tree=" + str(site), "add", "--force", "--all", "--", ".")
        return git("write-tree")
    finally:
        del os.environ["GIT_INDEX_FILE"]


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inventory(folder):
    result = {}
    for path in folder.rglob("*"):
        require(not path.is_symlink(), "Unexpected symlink in " + str(path))
        if path.is_file():
            result[path.relative_to(folder).as_posix()] = sha(path)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--compare", type=Path, help="directory made by tools/distribution.mjs")
    parser.add_argument("--prepare", action="store_true")
    parser.add_argument("--first", action="store_true", help="initial site with no parent")
    options = parser.parse_args()
    require(not os.environ.get("GIT_INDEX_FILE"), "Run this outside a Git hook.")
    require(not options.prepare or options.compare, "Compare a verified release before staging.")
    source = git("rev-parse", "HEAD")
    require(not git("ls-tree", "-r", "--name-only", source, "docs"),
            "Build output should stay out of main.")
    with tempfile.TemporaryDirectory(prefix="veyra-engine-pages-") as directory:
        tmp = Path(directory).resolve()
        folder = tmp / "source"
        folder.mkdir()
        checkout(source, folder, tmp / "source-index")
        npm = "npm.cmd" if os.name == "nt" else "npm"
        ci = [npm, "ci", "--ignore-scripts", "--no-audit", "--no-fund"]
        if options.offline:
            ci.append("--offline")
        if options.cache:
            ci.extend(["--cache", str(options.cache.resolve())])
        subprocess.run(ci, cwd=folder, check=True)
        for script in ("compiler", "site", "distribution"):
            args = ["node", "tools/" + script + ".mjs"]
            if script == "distribution":
                args.append("artifacts")
            subprocess.run(args, cwd=folder, check=True)
        if options.compare:
            require(inventory(options.compare) == inventory(folder / "artifacts"),
                    "Release artifacts differ from a fresh build.")
        site = folder / "docs"
        files = inventory(site)
        contents = json.loads((folder / "artifacts/manifest.json").read_text())
        recorded = {entry["path"]: entry["sha256"] for entry in contents["archives"][0]["files"]}
        require(files == recorded, "Site changed after packaging.")
        print("Verified", len(files), "files at", source)
        if not options.prepare:
            return
        remote = git("remote", "get-url", "--push", "origin").removesuffix(".git")
        require(remote in ("https://github.com/veyra-lang/engine", "git@github.com:veyra-lang/engine"),
                "Check the engine origin.")
        previous = git("branch", "-r", "--list", "origin/gh-pages")
        require(options.first == (not previous), "Fetch origin before preparing the Pages branch.")
        parent = [] if options.first else ["-p", git("rev-parse", "--verify", "origin/gh-pages")]
        if parent:
            keep_game_routes(site, parent[1])
        tree = stage(site, tmp / "site-index")
        names = git("ls-tree", "-r", "--name-only", tree).splitlines()
        require(set(names) == set(files), "Unexpected file in staged tree.")
        if parent and git("rev-parse", parent[1] + "^{tree}") == tree:
            print("No changes to Pages.")
            return
        commit = git("commit-tree", tree, *parent, "-m", "Build Veyra Engine from " + source)
        print("Prepared local Pages commit", commit)


if __name__ == "__main__":
    main()
