"""value: the summary of a run of `measure.sh`, read from what it wrote in its folder: every program the engine and
its children ran, by phase and per hour; every write, removal, link, clone and change of a file, judged against the
engine's own folders; the binds, listens and connects; the children of the engine still alive at the end; the calls
and their exits. Run as `python3 -I count.py <the run's folder> <the fake home> <the released command line's log>`."""

import collections
import os
import sys

run, home, recorder = sys.argv[1], sys.argv[2], sys.argv[3]
own = [home + "/.local/state/spwn-next", home + "/.local/share/spwn-next", home + "/.config/spwn-next", home + "/.cache/spwn-next"]
roots = [home + "/.local/state", home + "/.local/share", home + "/.config", home + "/.cache"]
marks = []
engines = []
for line in open(os.path.join(run, "phases.txt")):
    at, word, *rest = line.split()
    marks.append((int(at), word))
    if word in ("engine", "engine-again"):
        engines.append(int(rest[0]))
starts = {word[: -len("-start")]: at for at, word in marks if word.endswith("-start")}
ends = {word[: -len("-end")]: at for at, word in marks if word.endswith("-end")}
done = max(at for at, _ in marks)


def phase(at):
    for name, start in starts.items():
        if start <= at < ends.get(name, done + 1):
            return name
    return "edge"


parent, exited, events = {}, set(), []
for line in open(os.path.join(run, "trace.txt")):
    parts = line.rstrip("\n").split(" ")
    if len(parts) < 3:
        continue
    at, kind = int(parts[0]), parts[1]
    if kind == "fork":
        parent[int(parts[3])] = int(parts[2])
    elif kind == "exit":
        exited.add(int(parts[2]))
    events.append((at, kind, int(parts[2]), parts[3:]))


def under(pid):
    seen = set()
    while pid not in seen:
        if pid in engines:
            return True
        seen.add(pid)
        if pid not in parent:
            return False
        pid = parent[pid]
    return False


def judged(path):
    if path.startswith("/dev/"):
        return "a device"
    if path == recorder:
        return "the stand-in's own log"
    if any(path == folder or path.startswith(folder + "/") for folder in own):
        return "own"
    if path in roots:
        return "a root of own"
    if not path.startswith("/"):
        return "relative to a folder held"
    return "OUTSIDE"


minutes = {name: (ends.get(name, done) - start) / 60 for name, start in starts.items()}
programs = collections.Counter()
effects = collections.Counter()
sockets = collections.Counter()
for at, kind, pid, rest in events:
    who = "engine" if under(pid) else "client"
    if kind == "argv":
        programs[(phase(at), rest[0])] += who == "engine"
        if who == "client":
            programs[("client", rest[0])] += 1
    elif kind in ("bind", "listen", "connect", "connect-unix"):
        sockets[(who, kind, " ".join(rest[1:]))] += 1
    elif kind not in ("fork", "exit"):
        path = rest[-1]
        if path == "/dev/dtracehelper":
            continue
        verdict = judged(path) if not (kind.startswith("f") and rest[1] == "fd") else "by a descriptor"
        effects[(verdict, who, kind, rest[0], " ".join(rest[1:]))] += 1

print("phases (minutes):", ", ".join(f"{name} {value:.1f}" for name, value in sorted(minutes.items())))
print("== programs the engine and its children ran: phase, program -> count (per hour)")
for (ph, program), count in sorted(programs.items()):
    if count:
        rate = f" ({count / minutes[ph] * 60:.0f}/h)" if minutes.get(ph) else ""
        print(f"  {ph:8} {program:52} {count}{rate}")
print("== writes, removals, links, clones, changes: verdict, who, kind, process, what -> count")
for key, count in sorted(effects.items()):
    print(f"  {count:5}  " + "  ".join(key))
outside = sum(count for key, count in effects.items() if key[0] == "OUTSIDE")
print("== written outside the engine's own folders:", outside)
print("== binds, listens, connects: who, kind, what -> count")
for key, count in sorted(sockets.items()):
    print(f"  {count:5}  " + "  ".join(key))
alive = sorted(pid for pid in parent if under(pid) and pid not in exited and pid not in engines)
print("== children of the engine with no exit in the trace:", alive or "none")
calls = collections.Counter()
for line in open(os.path.join(run, "calls.txt")):
    at, code, *words = line.split()
    calls[(phase(int(at)), " ".join(words), code)] += 1
print("== calls: phase, words, exit -> count")
for (ph, words, code), count in sorted(calls.items()):
    print(f"  {count:5}  {ph:8} exit {code}  {words}")
