"""value: the summary of a run of `measure.sh`, read from what it wrote in its folder: every program the engine and
its children ran, by phase and per hour; every write, removal, link, clone and change of a file, judged against the
engine's own folders by the path it reached, a name relative to a folder followed to that folder; the binds, listens
and connects; the children of the engine still alive at the end; the calls and their exits; the paths dtrace could not
copy in, by the probe that lost them. It ends 1, each reason on a line that opens with `red:`, when an engine the run
started left no line in the trace, or when the engine asked sudo for more than the one ticket each opening gives back.
Run as
`python3 -I count.py <the run's folder> <the fake home> <the stand-ins' log>`.

invariant: a name that is not a path from the root is joined to the folder it was named from: the working folder of
its process (the engine and its clients start in `/`, a child in its parent's), or the folder a descriptor was opened
on, as the trace saw it opened; a descriptor the trace never saw opened is followed nowhere, and what it named is
counted OUTSIDE. A write is never held for being relative."""

import collections
import os
import re
import sys

run, home, recorder = sys.argv[1], sys.argv[2], sys.argv[3]
own = [home + "/.local/state/spwn-next", home + "/.local/share/spwn-next", home + "/.config/spwn-next", home + "/.cache/spwn-next"]
roots = [home + "/.local/state", home + "/.local/share", home + "/.config", home + "/.cache"]
here = "-2"
tickets = "/private/var/db/sudo/ts/"
writing = 0x60B
named = {"rmdir", "unlink", "mkdir", "chmod", "truncate", "chown", "lchown", "utimes", "setattrlist", "setxattr", "unlinkat", "mkdirat", "fchmodat", "fchownat", "setattrlistat", "symlink", "symlinkat", "fclonefileat", "rename", "link", "exchangedata", "renameat", "renameatx_np", "linkat", "clonefileat"}
named |= {one + "-from" for one in ("rename", "link", "exchangedata", "renameat", "renameatx_np", "linkat", "clonefileat")}
descriptors = {"fchmod", "fchown", "futimes", "fsetattrlist", "fsetxattr", "ftruncate"}
aliases = (("/tmp/", "/private/tmp/"), ("/var/", "/private/var/"), ("/etc/", "/private/etc/"))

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


def spelled(path):
    path = os.path.normpath(path)
    for alias, real in aliases:
        if path + "/" == alias or path.startswith(alias):
            return real + path[len(alias) :]
    return path


parent, exited, events = {}, set(), []
for line in open(os.path.join(run, "trace.txt")):
    parts = line.rstrip("\n").split(" ", 2)
    if len(parts) < 3 or not parts[0].isdigit():
        continue
    at, kind, rest = int(parts[0]), parts[1], parts[2]
    events.append((at, kind, rest))
    if kind == "fork":
        father, child = rest.split()
        parent[int(child)] = int(father)
    elif kind == "exit":
        exited.add(int(rest))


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


def judged(path, process):
    if path is None:
        return "OUTSIDE (a descriptor the trace never saw opened)"
    if process == "sudo" and path.startswith(tickets):
        return "sudo's own tickets"
    if path.startswith("/dev/"):
        return "a device"
    if path == recorder:
        return "the stand-ins' own log"
    if any(path == folder or path.startswith(folder + "/") for folder in own):
        return "own"
    if path in roots:
        return "a root of own"
    return "OUTSIDE"


cwd, files = {}, {}


def folder(pid, dirfd):
    if dirfd == here:
        return cwd.get(pid, "/")
    return files.get(pid, {}).get(int(dirfd))


def reached(pid, dirfd, path):
    if path.startswith("/"):
        return spelled(path)
    base = folder(pid, dirfd)
    return None if base is None else spelled(os.path.join(base, path))


minutes = {name: (ends.get(name, done) - start) / 60 for name, start in starts.items()}
programs = collections.Counter()
effects = collections.Counter()
sockets = collections.Counter()
for at, kind, rest in events:
    if kind == "fork":
        father, child = (int(one) for one in rest.split())
        cwd[child] = cwd.get(father, "/")
        files[child] = dict(files.get(father, {}))
        continue
    if kind == "exit":
        continue
    pid = int(rest.split(" ", 1)[0])
    who = "engine" if under(pid) else "client"
    if kind == "argv":
        program = rest.split(" ", 1)[1]
        programs[(phase(at), program)] += who == "engine"
        if who == "client":
            programs[("client", program)] += 1
    elif kind in ("bind", "listen", "connect", "connect-unix"):
        sockets[(who, kind, " ".join(rest.split(" ")[2:]))] += 1
    elif kind == "opened":
        _, process, flags, dirfd, got, path = rest.split(" ", 5)
        path = reached(pid, dirfd, path)
        if int(got) >= 0 and path is not None:
            files.setdefault(pid, {})[int(got)] = path
        if int(flags, 16) & writing and path != "/dev/dtracehelper":
            effects[(judged(path, process), who, "write-open", process, path or "?")] += 1
    elif kind == "chdir":
        _, process, dirfd, got, path = rest.split(" ", 4)
        path = reached(pid, dirfd, path)
        if int(got) == 0 and path is not None:
            cwd[pid] = path
    elif kind == "fchdir":
        _, process, _, fd = rest.split(" ")
        if fd.isdigit() and int(fd) in files.get(pid, {}):
            cwd[pid] = files[pid][int(fd)]
    elif kind in named:
        _, process, dirfd, got, path = rest.split(" ", 4)
        path = reached(pid, dirfd, path)
        effects[(judged(path, process), who, kind, process, path or "?")] += 1
    elif kind in descriptors:
        _, process, _, fd = rest.split(" ")
        path = files.get(pid, {}).get(int(fd))
        effects[(judged(path, process), who, kind, process, path or f"fd {fd}")] += 1

print("phases (minutes):", ", ".join(f"{name} {value:.1f}" for name, value in sorted(minutes.items())))
print("== programs the engine and its children ran: phase, program -> count (per hour)")
for (ph, program), count in sorted(programs.items()):
    if count:
        rate = f" ({count / minutes[ph] * 60:.0f}/h)" if minutes.get(ph) else ""
        print(f"  {ph:8} {program:52} {count}{rate}")
print("== writes, removals, links, clones, changes: verdict, who, kind, process, what -> count")
for key, count in sorted(effects.items()):
    print(f"  {count:5}  " + "  ".join(key))
outside = sum(count for key, count in effects.items() if key[0].startswith("OUTSIDE"))
print("== written outside the engine's own folders:", outside)
print("== binds, listens, connects: who, kind, what -> count")
for key, count in sorted(sockets.items()):
    print(f"  {count:5}  " + "  ".join(key))
alive = sorted(pid for pid in parent if under(pid) and pid not in exited and pid not in engines)
print("== children of the engine with no exit in the trace:", alive or "none")
lost = collections.Counter()
for line in open(os.path.join(run, "dtrace.log")):
    if "invalid address" in line:
        probe = re.search(r"\(ID \d+: ([^)]+)\)", line)
        lost[probe.group(1) if probe else line.strip()] += 1
print("== paths dtrace could not copy in, by the probe that lost them:", sum(lost.values()))
for probe, count in sorted(lost.items()):
    print(f"  {count:5}  {probe}")
calls = collections.Counter()
for line in open(os.path.join(run, "calls.txt")):
    at, code, *words = line.split()
    calls[(phase(int(at)), " ".join(words), code)] += 1
print("== calls: phase, words, exit -> count")
for (ph, words, code), count in sorted(calls.items()):
    print(f"  {count:5}  {ph:8} exit {code}  {words}")

followed = {int(rest.split(" ", 1)[0]) for _, _, rest in events}
red = [f"the trace followed nothing of the engine {pid}" for pid in engines if pid not in followed]
if not engines:
    red.append("the run started no engine")
asked = sum(count for (ph, program), count in programs.items() if ph != "client" and program == "/usr/bin/sudo")
if asked > len(engines):
    red.append(f"the engine ran sudo {asked} times over {len(engines)} openings")
for reason in red:
    print("red:", reason)
sys.exit(1 if red else 0)
