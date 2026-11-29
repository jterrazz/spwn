#!/usr/bin/env python3
"""Trial 8: Go mutation on one file of a family, the killer being "rebuild the spec binary, run the family's story
documents".

usage: go-mutation-by-stories.py <machines dir> <gremlins binary> <file under apps/engine> <story filter>
  e.g. go-mutation-by-stories.py machines ~/tools/bin/gremlins settings/judge.go usecases/settings

No tool tried takes a custom test command and builds on this bench, so the trial splits the work: gremlins (dry run)
finds the mutants and their positions, this driver applies each one in place, rebuilds the spec binary, runs the
story documents, then the family's Go tests, and restores the file. It prints one line per mutant and the totals.
Run it on a clean checkout: it rewrites the file under test and restores it with git.
"""
import pathlib
import re
import subprocess
import sys
import time

SWAPS = {
    "CONDITIONALS_NEGATION": {"==": "!=", "!=": "==", "<=": ">", ">=": "<", "<": ">=", ">": "<="},
    "CONDITIONALS_BOUNDARY": {"<=": "<", ">=": ">", "<": "<=", ">": ">="},
    "ARITHMETIC_BASE": {"+": "-", "-": "+", "*": "/", "/": "*", "%": "*"},
    "INCREMENT_DECREMENT": {"++": "--", "--": "++"},
    "INVERT_NEGATIVES": {"-": "+"},
}


def run(command, cwd, env=None, limit=900):
    started = time.monotonic()
    try:
        done = subprocess.run(command, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=limit)
        code = done.returncode
    except subprocess.TimeoutExpired:
        code = 124
    return code, time.monotonic() - started


def main():
    machines = pathlib.Path(sys.argv[1]).resolve()
    gremlins, target, stories = sys.argv[2], sys.argv[3], sys.argv[4]
    engine = machines / "apps/engine"
    source = engine / target
    package = "./" + str(pathlib.Path(target).parent) + "/"
    version = subprocess.run(["git", "describe", "--tags", "--always", "--long"], cwd=machines, stdout=subprocess.PIPE, text=True).stdout.strip()
    build = ["go", "build", "-tags", "world", "-ldflags", f"-X github.com/jterrazz/studio-station/apps/engine/wire.version={version}", "-o", ".artifacts/go/station-test", "./apps/engine/cmd/station"]
    import os

    story_env = dict(os.environ, STATION_SPEC_BUILT="1")
    story_run = ["npm", "--workspace", "specs", "exec", "--", "vitest", "--run", "--maxWorkers=6", stories]

    code, seconds = run(build, machines)
    print(f"clean build: rc={code} in {seconds:.1f}s")
    code, seconds = run(story_run, machines, story_env)
    print(f"clean stories ({stories}): rc={code} in {seconds:.1f}s")
    if code != 0:
        sys.exit("the stories are red on the clean tree: nothing to measure")
    code, seconds = run(["go", "test", "-count=1", package], engine)
    print(f"clean go test {package}: rc={code} in {seconds:.1f}s")

    started = time.monotonic()
    listing = subprocess.run([gremlins, "unleash", "--dry-run", "--tags", "world", "."], cwd=engine, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout
    listing = re.sub(r"\x1b\[[0-9;]*m", "", listing)
    found = re.findall(rf"^\s*(RUNNABLE|NOT COVERED)\s+(\w+) at {re.escape(target)}:(\d+):(\d+)\s*$", listing, re.M)
    print(f"gremlins dry run: {len(found)} mutants in {target}, {sum(1 for status, *_ in found if status == 'RUNNABLE')} of them covered by the Go tests, listed in {time.monotonic() - started:.0f}s (the coverage of the whole module)")
    print()

    original = source.read_text()
    lines = original.split("\n")
    rows = []
    for status, mutator, line, column in sorted(found, key=lambda row: (int(row[2]), int(row[3]), row[1])):
        line, column = int(line), int(column)
        text = lines[line - 1]
        swap = next((token for token in sorted(SWAPS.get(mutator, {}), key=len, reverse=True) if text.startswith(token, column - 1)), None)
        label = f"{target}:{line}:{column} {mutator}"
        if swap is None:
            print(f"{label}: UNAPPLIED (no known operator at the position)")
            rows.append((label, "unapplied", "", 0.0, text.strip()))
            continue
        replacement = SWAPS[mutator][swap]
        mutated = list(lines)
        mutated[line - 1] = text[: column - 1] + replacement + text[column - 1 + len(swap) :]
        source.write_text("\n".join(mutated))
        try:
            build_code, build_seconds = run(build, machines)
            if build_code != 0:
                verdict, go_verdict, cost = "not viable", "", build_seconds
            else:
                story_code, story_seconds = run(story_run, machines, story_env)
                go_code, _ = run(["go", "test", "-count=1", package], engine)
                verdict = "killed" if story_code != 0 else "LIVED"
                go_verdict = "killed" if go_code != 0 else "LIVED"
                cost = build_seconds + story_seconds
        finally:
            source.write_text(original)
        covered = "covered" if status == "RUNNABLE" else "not covered"
        print(f"{label} `{swap}` -> `{replacement}`: stories {verdict}, go tests {go_verdict or 'n/a'} ({covered} by them), {cost:.1f}s")
        rows.append((label, verdict, go_verdict, cost, text.strip()))
    run(build, machines)

    viable = [row for row in rows if row[1] in ("killed", "LIVED")]
    print()
    print(f"mutants: {len(rows)}; not viable (do not compile): {sum(1 for row in rows if row[1] == 'not viable')}; unapplied: {sum(1 for row in rows if row[1] == 'unapplied')}; viable: {len(viable)}")
    print(f"killed by the story documents: {sum(1 for row in viable if row[1] == 'killed')}; by the family's Go tests: {sum(1 for row in viable if row[2] == 'killed')}; by neither: {sum(1 for row in viable if row[1] == 'LIVED' and row[2] == 'LIVED')}")
    if viable:
        costs = [row[3] for row in viable]
        print(f"cost per viable mutant (rebuild + stories): mean {sum(costs) / len(costs):.1f}s, max {max(costs):.1f}s, total {sum(costs):.0f}s")
    print("surviving the story documents:")
    for label, verdict, go_verdict, _, text in rows:
        if verdict == "LIVED":
            print(f"  {label} (go tests: {go_verdict})  | {text[:110]}")


main()
