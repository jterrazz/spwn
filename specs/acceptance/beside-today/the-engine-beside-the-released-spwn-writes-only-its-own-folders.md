# The engine beside the installed Spwn writes only its own folders, and runs only reads

- Where: a throwaway macOS guest where `sudo` asks nothing (for dtrace), never a Mac a person uses: `measure.sh` refuses any host but a virtual Mac. Its account is not the story's: every path the engine is handed is a fake home in `/private/tmp`.
- Given: the programs of the tree built for darwin with no seam of a proof, the engine at its place in an app, `Spwn Next.app/Contents/Resources/bin/spwn-engine`, which `measure.sh` reads from `app/engine/shipped.ts`; a fake home holding `~/.ssh/config`, `~/.zshrc` and, in `~/.local/bin`, stand-ins of `gh` and `npm` that answer as a person signed in to nothing would and write their words down outside the home.
- Do: `zsh -l specs/acceptance/beside-today/measure.sh` from a clone of the tree. It lists the fake home, `/private/tmp`, the account's own folders (keychains, the security preferences, `~/.ssh`, `~/.local`, `~/.config`, `~/.cache`, `~/.zshrc`, `~/Library/LaunchAgents`, TCC's folder) and sudo's tickets; starts `measure.d` under dtrace, handed the names of the engine and of the command line; starts the engine as Spwn Next starts it, `internal engine`, its stdin a pipe the script holds, in `/`, with HOME, LANG and the PATH `/usr/bin:/bin:/usr/sbin:/sbin` alone; then
    1. for 30 minutes asks `engine beat 'This Mac'` every 30 seconds, as the window's timer will;
    2. for 5 minutes asks every looking call of This Mac once per 30 seconds;
    3. for 5 minutes asks `pages read machine/overview` every 2 seconds, as a page held open does;
    4. reads the engine's TCP sockets, kills it with `kill -9` while a page read is in flight, starts it again, asks its status and the page, and closes its stdin;
    5. lists everything again; `count.py` writes the summary, `~/beside-today/summary.txt`. The script ends 1 when the trace followed nothing of an engine it started, so a run that saw no engine attests nothing.
- Expect:
    1. Every file the engine and its children open to write, rename, remove, link, clone or change lies under the four `spwn-next` folders of the fake home, or is a root of them the home lacked (`~/.local/state`, `~/.local/share`, made 0700), a terminal, the stand-ins' own log, or the account's record in sudo's own folder, which `sudo -k` marks as given back; the listings of `/private/tmp` and of the account's own folders move only by processes the trace does not follow.
    2. Every program they run is a read: `df`, `du` of one folder, `ps`, `pmset -g batt`, `date`, `printenv HOME`, `sw_vers`, `uname -s`, `sysctl -n`, `ioreg`, `netstat -ib`, `launchctl list`, `lsof` of the listeners, `gh api user`, `npm whoami`, and the list of the engine's own Tart in its own folder. Three are no read. At the first opening of a home, `curl` and `tar` place that Tart. At every opening, `sudo -k` gives back a ticket of sudo: an engine killed with the child of its plan leaves nothing that says a ticket was held, and on a terminal the ticket outlives the process that took it. It asks no password and runs nothing as root. Never another `sudo`, which makes the run red, nor `security`, `osascript`, `tailscale` or `ssh`.
    3. `gh` and `npm` run at most twice per looking period, for the accounts and for the overview, and once per page read; never on a beat.
    4. The engine binds no TCP socket; it starts again over the socket it left when killed; no child of it outlives it; it ends within 5 seconds of its stdin closing.
- What it cannot see: the words of a run, which dtrace cannot copy in, so that the one `sudo` is `-k` rests on reading `core/engine/system/internal/application/root/child.ts`; what a daemon writes when the engine asks it over XPC (`cfprefsd`, `securityd`), which is that daemon's process; a path dtrace could not copy in is counted, not named.
- Attestation: what `summary.txt` counts, with the commit it ran, written below.

## Attested on 2026-12-24

By this script, in a throwaway guest (NAT), at `3bb8a3d78c`; the engine's sha256 `a050e708…0063`. Idle 30.1 minutes (60 beats), looking 5.1 minutes (10 periods of 12 calls), pages 5.0 minutes (140 reads), then the restart; every call answered exit 0.

| Program the engine ran                     | Opening | Idle | Looking | Pages | Restart |
| ------------------------------------------ | ------- | ---- | ------- | ----- | ------- |
| its own `tart`                             | 1       | 29   | 16      | 145   | 3       |
| `/bin/df`                                  | 0       | 30   | 26      | 145   | 2       |
| `gh`, `npm` (the stand-ins)                | 0       | 0    | 20 each | 140   | 2       |
| `/usr/bin/pmset`, `/bin/date`              | 0       | 0    | 20 each | 140   | 2       |
| `/usr/sbin/sysctl`                         | 0       | 90   | 18      | 15    | 0       |
| `/usr/bin/uname`                           | 2       | 30   | 6       | 5     | 2       |
| `/usr/sbin/ioreg`, `/usr/sbin/netstat`     | 0       | 30   | 6       | 5     | 0       |
| `/usr/bin/du`                              | 0       | 0    | 30      | 0     | 0       |
| `/bin/launchctl`, `/usr/sbin/lsof`         | 0       | 0    | 10 each | 0     | 0       |
| `/usr/bin/printenv`                        | 0       | 0    | 10      | 0     | 0       |
| `/usr/bin/sw_vers`, `/usr/bin/sudo`        | 1       | 0    | 0       | 0     | 1       |
| `/bin/ps`, `/usr/bin/curl`, `/usr/bin/tar` | 1, 1, 2 | 0    | 0       | 0     | 0       |

`/bin/bash` ran the stand-ins, once each time.

1. Held. Written outside the engine's own folders: 0. It made the roots `.local/state` and `.local/share` the home lacked and its own folder in each; the stand-ins' shell opened `/dev/tty` and their log, `sudo -k` the account's record. No path was lost to dtrace. The account's own folders and the listing of sudo's tickets did not move; in `/private/tmp`, only the log of the guest's own agent did.
2. Held: one `sudo` at each of the two openings, none besides.
3. Held.
4. Held: no TCP socket at the start or before the kill; the engine started again over the socket it left; no child of it without an exit; it ended within 5 seconds of its stdin closing. It connected 42 times to `/var/run/mDNSResponder`, the system's resolver.
