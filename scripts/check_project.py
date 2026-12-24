#!/usr/bin/env python3
"""Check the repository's documents, skills, data files, code folders and asset licences.

Usage: python3 scripts/check_project.py [repository root]
Exits with 1 and lists every problem when a check fails.
"""

import json
import os
import re
import sys
from pathlib import Path

MAX_INSTRUCTION_LINES = 200
MAX_DESCRIPTION_LENGTH = 1024
MEDIA_SUFFIXES = {
    ".glb", ".gltf", ".fbx", ".obj", ".blend", ".dae",
    ".png", ".jpg", ".jpeg", ".webp", ".tga", ".exr", ".hdr", ".svg", ".psd",
    ".wav", ".ogg", ".mp3", ".flac",
    ".ttf", ".otf", ".woff", ".woff2",
}
THIRD_PARTY = ("game", "assets", "third_party")
ORIGINAL = ("game", "assets", "original")
APPROVED_PICTURES = ("game", "browser-tests", "approved")  # drawn by the game itself
REQUIRED = [
    "CLAUDE.md",
    "docs/STATUS.md",
    "docs/lessons.md",
    "docs/reference/assets.md",
]
# What each folder in game/src may import. Everything may import from itself.
LAYERS = {
    "core": set(),
    "engine": {"core"},
    "rules": {"core"},
    "models": {"core"},
    "app": {"core", "engine", "rules", "content"},
    "tools": {"core", "engine", "rules", "models", "app", "content"},
}
GENERATED = {"node_modules", "dist", "test-results"}
IMPORT = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*["'](\.[^"'?]*)""")
WEBGL = re.compile(r"\bWebGL\w*Context\b|getContext\(\s*[\"']webgl|\bGPUDevice\b")
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
CODE = re.compile(r"```.*?```|`[^`\n]*`", re.DOTALL)


def read(path):
    return path.read_text(encoding="utf-8")


def visible_files(root, folder, pattern="*"):
    """Files under a folder, leaving out hidden, installed and generated ones."""
    base = root / folder
    return sorted(
        path
        for path in base.rglob(pattern)
        if path.is_file()
        and not any(part.startswith(".") or part in GENERATED for part in path.relative_to(base).parts)
    )


def check_required(root):
    return [f"{name}: required file is missing" for name in REQUIRED if not (root / name).is_file()]


def check_instructions(root):
    path = root / "CLAUDE.md"
    if not path.is_file():
        return []
    count = len(read(path).splitlines())
    if count >= MAX_INSTRUCTION_LINES:
        return [f"CLAUDE.md: {count} lines, keep it under {MAX_INSTRUCTION_LINES}"]
    return []


def check_skills(root):
    problems = []
    for folder in sorted((root / ".claude/skills").glob("*/")):
        label = f".claude/skills/{folder.name}/SKILL.md"
        path = folder / "SKILL.md"
        if not path.is_file():
            problems.append(f"{label}: missing")
            continue
        match = re.match(r"---\n(.*?)\n---\n", read(path), re.DOTALL)
        if not match:
            problems.append(f"{label}: must start with a header between --- lines")
            continue
        header = match.group(1)
        name = re.search(r"^name:[ \t]*(.+)$", header, re.MULTILINE)
        if not name or name.group(1).strip().strip("\"'") != folder.name:
            problems.append(f"{label}: name must be {folder.name}")
        # A description may continue on indented lines.
        description = re.search(r"^description:[ \t]*(.*(?:\n[ \t]+.*)*)", header, re.MULTILINE)
        text = " ".join(description.group(1).split()) if description else ""
        text = re.sub(r"^[>|][+-]?\s*", "", text)
        if not text:
            problems.append(f"{label}: description is missing")
        elif len(text) > MAX_DESCRIPTION_LENGTH:
            problems.append(f"{label}: description is over {MAX_DESCRIPTION_LENGTH} characters")
    return problems


def check_links(root):
    problems = []
    paths = [root / "README.md", root / "CLAUDE.md"]
    paths += visible_files(root, "docs", "*.md") + visible_files(root, "game", "*.md")
    for path in paths:
        if not path.is_file() or THIRD_PARTY == path.relative_to(root).parts[:3]:
            continue
        for target in LINK.findall(CODE.sub("", read(path))):
            if re.match(r"[a-z][a-z0-9+.-]*:|#", target, re.IGNORECASE):
                continue
            if not (path.parent / target.split("#")[0]).exists():
                problems.append(f"{path.relative_to(root)}: broken link to {target}")
    return problems


def check_records(root):
    """Check names and statuses of decisions, plans and logs."""
    problems = []
    folders = {
        "docs/decisions": (r"\d{4}-[a-z0-9-]+\.md", "NNNN-short-name.md"),
        "docs/plans": (r"[a-z0-9-]+\.md", "short-name.md"),
        "docs/logs": (r"\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md", "YYYY-MM-DD-topic.md"),
    }
    numbers = {}
    for folder, (pattern, example) in folders.items():
        index = root / folder / "README.md"
        index_text = read(index) if index.is_file() else ""
        for path in visible_files(root, folder):
            if path.name == "README.md":
                continue
            label = path.relative_to(root)
            if not re.fullmatch(pattern, path.name):
                problems.append(f"{label}: name must look like {example}")
                continue
            if folder == "docs/logs":
                continue
            if not re.search(r"^- \*\*Status:\*\* \S", read(path), re.MULTILINE):
                problems.append(f"{label}: needs a status line")
            if f"({path.name})" not in index_text:
                problems.append(f"{label}: is not listed in {folder}/README.md")
            if folder == "docs/decisions":
                number = path.name[:4]
                if number in numbers:
                    problems.append(f"{label}: number is already used by {numbers[number]}")
                numbers.setdefault(number, path.name)
    return problems


def check_data(root):
    problems = []
    for path in visible_files(root, "game", "*.json"):
        try:
            json.loads(read(path))
        except ValueError as error:
            problems.append(f"{path.relative_to(root)}: invalid JSON, {error}")
    return problems


def check_layers(root):
    """Keep the folders in game/src independent, as described in docs/reference/engine.md."""
    problems = []
    source = root / "game/src"
    for path in visible_files(root, "game/src", "*.ts"):
        label = path.relative_to(root)
        layer = path.relative_to(source).parts[0]
        if layer not in LAYERS:
            problems.append(f"{label}: put it in one of these folders: {', '.join(LAYERS)}")
            continue
        text = read(path)
        for target in IMPORT.findall(text):
            resolved = Path(os.path.normpath(path.parent / target))
            if resolved.is_relative_to(source):
                used = resolved.relative_to(source).parts[0]
            elif resolved.is_relative_to(root / "game/content"):
                used = "content"
            else:
                used = "files outside game/src and game/content"
            if used != layer and used not in LAYERS[layer]:
                problems.append(f"{label}: {layer} may not use {used}")
        if layer != "engine" and WEBGL.search(text):
            problems.append(f"{label}: only the engine folder may talk to the graphics card")
    return problems


def table_rows(text, heading):
    """Rows of the first table under a heading, without its header rows."""
    section = re.search(rf"^## {re.escape(heading)}\n(.*?)(?=^## |\Z)", text, re.MULTILINE | re.DOTALL)
    lines = [line for line in (section.group(1) if section else "").splitlines() if line.startswith("|")]
    return [[cell.strip() for cell in line.strip().strip("|").split("|")] for line in lines[2:]]


def check_assets(root):
    register = root / "docs/reference/assets.md"
    if not register.is_file():
        return []
    problems = []
    text = read(register)
    allowed_section = re.search(r"^## Allowed licences\n(.*?)(?=^## |\Z)", text, re.MULTILINE | re.DOTALL)
    allowed = set(re.findall(r"^- `([^`]+)`", allowed_section.group(1) if allowed_section else "", re.MULTILINE))
    packs = set()
    for row in table_rows(text, "Register"):
        pack = row[0].strip("`")
        packs.add(pack)
        if len(row) != 6 or not all(row):
            problems.append(f"docs/reference/assets.md: {pack or 'a row'} needs all six columns filled in")
        elif row[3].strip("`") not in allowed:
            problems.append(f"docs/reference/assets.md: {pack} uses {row[3]}, which is not on the allowed list")

    unregistered = set()
    for path in visible_files(root, "game"):
        parts = path.relative_to(root).parts
        if parts[:3] == THIRD_PARTY and len(parts) > 4:
            if parts[3] not in packs:
                unregistered.add(parts[3])
        elif path.suffix.lower() == ".png" and parts[:3] == APPROVED_PICTURES:
            continue
        elif path.suffix.lower() in MEDIA_SUFFIXES and parts[:3] != ORIGINAL:
            problems.append(
                f"{path.relative_to(root)}: move it to game/assets/original/ or game/assets/third_party/<pack>/"
            )
    problems += [
        f"game/assets/third_party/{pack}: is not in docs/reference/assets.md" for pack in sorted(unregistered)
    ]
    return problems


CHECKS = [
    check_required,
    check_instructions,
    check_skills,
    check_links,
    check_records,
    check_data,
    check_layers,
    check_assets,
]


def run(root):
    return [problem for check in CHECKS for problem in check(root)]


def main():
    root = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent).resolve()
    problems = run(root)
    for problem in problems:
        print(f"- {problem}")
    print(f"{len(problems)} problem(s) found." if problems else "All project checks passed.")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
