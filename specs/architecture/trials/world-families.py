#!/usr/bin/env python3
"""Trial 10: per world file under machines/specs/usecases/worlds, the first-level story folders whose `env:` names it.

usage: world-families.py <machines/specs/usecases>

A story document names a world as a bare word of its `env:` key (one word, a flow list or a block list). Three env
sets of the runner are a world under another name (machines/specs/cli/cli.specification.ts): they count for it.
"""
import pathlib
import re
import sys

ALIASES = {"no-block": "two-macs", "two-macs-tart": "two-macs", "two-macs-vz": "two-macs"}


def env_words(text):
    lines = text.splitlines()
    for index, line in enumerate(lines):
        match = re.match(r"^env:\s*(.*)$", line)
        if not match:
            continue
        inline = match.group(1).strip()
        if inline.startswith("["):
            return [word.strip().strip("'\"") for word in inline.strip("[]").split(",") if word.strip()]
        if inline:
            return [inline.strip("'\"")]
        words = []
        for following in lines[index + 1 :]:
            item = re.match(r"^\s+-\s+(.*)$", following)
            if not item:
                break
            words.append(item.group(1).strip().strip("'\""))
        return words
    return []


def main():
    usecases = pathlib.Path(sys.argv[1])
    worlds = sorted(path.stem for path in (usecases / "worlds").glob("*.json"))
    families = {world: {} for world in worlds}
    documents = 0
    without_world = 0
    for document in sorted(usecases.rglob("*.spec.yaml")):
        relative = document.relative_to(usecases)
        if "__fixtures__" in relative.parts:
            continue
        documents += 1
        family = relative.parts[0]
        named = {ALIASES.get(word, word) for word in env_words(document.read_text()) if "=" not in word}
        named &= set(worlds)
        if not named:
            without_world += 1
        for world in named:
            families[world][family] = families[world].get(family, 0) + 1
    print(f"{len(worlds)} world files, {documents} story documents, {without_world} of them naming no world")
    print()
    print("| World | Folders | Documents | The folders (documents) |")
    print("| --- | ---: | ---: | --- |")
    for world in sorted(worlds, key=lambda name: (-len(families[name]), name)):
        by_family = families[world]
        listed = ", ".join(f"{family} ({count})" for family, count in sorted(by_family.items(), key=lambda item: (-item[1], item[0])))
        print(f"| `{world}` | {len(by_family)} | {sum(by_family.values())} | {listed or 'none'} |")
    print()
    counts = [len(families[world]) for world in worlds]
    print(f"named by no folder: {counts.count(0)}; by exactly one: {counts.count(1)}; by two to four: {sum(1 for count in counts if 2 <= count <= 4)}; by five or more: {sum(1 for count in counts if count >= 5)}")
    print("named by no story document: " + ", ".join(world for world in worlds if not families[world]))


main()
