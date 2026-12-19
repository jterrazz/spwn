# ports

See what listens on a machine, and share a port beyond it.

A share names who reaches a port: the machine alone (`local`), the private network its owner's machines share (`private`), or anyone on the internet (`public`). One that names none reaches the private network, as the words of `ports share` say, never the internet. A private share asks nothing, as the approved command says (`spwn ports share <port> [--to <audience>]`). A public share, which the internet reaches through the funnel, asks its audience typed again, `--confirm public`, which the engine matches like every word typed; a caller that gives no word, a paired Mac among them, is refused it. Beyond the machine a share goes through Tailscale on that machine: `tailscale serve` for the private network, `tailscale funnel` for the internet, on the first of 443, 8443 and 10000 that serves nothing.

```sh
.artifacts/go/spwn ports share 3000 --on build                # the private network
.artifacts/go/spwn ports share 3000 --on build --to local
.artifacts/go/spwn ports share 3000 --on build --to public --confirm public
.artifacts/go/spwn ports unshare 3000 --on build
.artifacts/go/spwn ports declare 8080 --on mini --via lan
.artifacts/go/spwn ports list --on build --all
.artifacts/go/spwn ports https off --on mini
```

## Read it in five minutes

1. `extension.ts`: the composition, which hands the declaration the host's clock and the presenter; `internal/application/declaration.ts`, the declaration: six calls, the page, the job `tailnet` and the history `ports`.
2. `contract/ports.ts`: the calls, their documents, each way they fail and its repair, and the word a public share asks.
3. `internal/domain/ports.ts` and `address.ts`: the rules, pure: a port Spwn shares, the table it keeps, what `tailscale serve status --json` reads as, which entry is Spwn's, which port a share may take, and what `ss` and `lsof` read as and who reaches each address.
4. `internal/application/ports.ts`: one use case per call, the beat that takes back what is owed, the line of the overview; each program it runs is cut off at a bound it is handed.
5. `internal/infrastructure/`: the two adapters. `clock/clock.ts` is the host's clock that bounds each program, 30 s; `page/ports.ts` is the presenter, which folds what `ports.list` answered into the Ports page of one machine and asks for nothing.
6. `specs/ports/`: the conformance suite of the API and the manifest, the word of a public share, then the table of K11, every path that drops a share by the mode it was served in, on a machine of the extension harness (`@spwn/core/engine/extensiontest`) on the emulator's Ubuntu and macOS and their `tailscale` model (`@spwn/core/engine/extensiontest/systems`); the bound, on a machine of the harness that answers what it is told, and the real clock.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- The ports of a machine Spwn shares and was told of, with each share's audience and link, and the entries of the private network it owes a removal: one table per machine, the history `ports`, its last word alone.
- The rule of K11: every path that drops what a share serves (unshared, narrowed, moved to another audience, gone outside Spwn) takes its entry back in the mode it was served in; a removal the network fails is owed and asked again at every beat; an entry, stale or someone else's, gives its port to no share, and only an entry as Spwn set it, same port, mode and target, is ever taken back.
- Who reaches each port a program of the machine listens on, read from its addresses: a loopback the machine alone, an address of the tailnet the private network, any other address what the network around it reaches, which needs its owner.
- The scheme of a machine's private links, https with a certificate or plain http, kept in its table.
- The calls `ports.list`, `ports.share`, `ports.unshare`, `ports.declare`, `ports.undeclare`, `ports.https`, and every error code that starts with `ports.`.
- The page `ports`, the job `tailnet`, the history `ports`.

## Never

- Running a command by itself: the handle is its only way to a machine. It declares no plan of root: on Linux, Tailscale lets the machine's user serve only as its operator, which the owner sets once (`sudo tailscale set --operator=<user>`); until then a share is refused as `ports.refused`, in Tailscale's words.
- Sharing the machine's ssh, 22, or a port of the system, below 1024.
- Serving a share again by itself: a share whose entry the network no longer serves is forgotten at the next beat, so a share never outlives the machine that served it.
- Reading a file of a home: its one grant is `run-on-machine`.
- Answering a declared URL's query or its fragment, or taking a URL that names a user: either may hold a secret, so `ports declare` refuses, as `ports.bad-url`, a URL that is not http or https with a host and no user, and every answer says a URL by its scheme, its host, its port and its path, while the table keeps it whole. A URL kept that a declaration would refuse is not answered.

## What is a seed here

- `ports list` reads the listeners as the machine's user: on a Mac, `lsof` lists that user's sockets alone, so a port a program of another account listens on is not listed. Where a machine sits is no concept of the API, so a port of a guest behind its Mac that listens on every interface needs you, though only its Mac reaches it.
- A declared port checked at each list is owed.
- What `ss` and `lsof` print of a listener is the models' HYPOTHESIS of 2026-11-30 (`packages/test/systems/programs/ss`, `lsof`), attested by no real run yet: the real runner starts no listener.
- `ports https off` serves the private shares of a machine over plain http; a public share stays https, the one scheme Funnel takes. That Tailscale serves `--http` as the model says is part of the model's HYPOTHESIS of 2026-11-30, the last line below.
- A share is served by the Tailscale of the machine it names, and a port of a machine is reached on that machine's own loopback: a guest's port carried to its Mac's tailnet is no concept of the API yet.
- The ports declared public are a record of this extension until the Machinefile holds them as a key (S4-08).
- What a signed-in Tailscale answers is the model's HYPOTHESIS of 2026-11-30 (`packages/test/systems/programs/tailscale`), attested by no real run: no proof signs in to a tailnet.
