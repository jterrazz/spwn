# ADR-020: A public share asks its audience typed again, and is served by the machine's own Tailscale

**Status:** Proposed
**Date:** 2026-11-30

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

A share of a port decides who can reach a program: the machine itself, the private network the owner's machines share, or anyone on the internet. The command's words, which the owner approved (`rework/cli-target/COMMANDS.md`, `ports.share`), name the three audiences and their default: "| `--to <audience>` | | `local`, `private` or `public` | `private` | Who may reach it. |". So a share that names none reaches the private network; that is not decided here. The words ask no confirmation of a share, and leave open what serves it and what Spwn keeps of it.

The released product shared through Tailscale on the Mac and kept leases in its own records; it met one invariant in eleven ways (K11 of the legacy judgment): every path that drops a reservation unshares its entry in the mode it was served in, a failed removal is owed and retried at each beat, and a stale entry gives its port to nobody.

## Decision

- A private or local share asks no word, as the approved usage says, `spwn ports share <port> [--to <audience>]`; `--confirm` with it is bad usage.
- A public share, which the internet reaches through the funnel, asks its audience typed again, `--confirm public`: the word names the audience, never the port, which any caller that knows the port would type. The engine matches it like every word typed, so `--yes`, another word, or no word serves nothing, and a caller that can give no word, a paired Mac today, is refused a public share until FAR-CONFIRM. This is stricter than the approved block, which asks nothing, and waits on the owner's word (the orchestrator's ruling of 2026-12-01, in `rework/DECISIONS.md`).
- A share beyond the machine goes through the Tailscale of the machine it names, by its command line alone: `serve` for the private network, `funnel` for the internet on the first free of 443, 8443 and 10000. No plan of root is declared: on Linux the owner makes the machine's user Tailscale's operator once, and a share is refused in Tailscale's words until then.
- The extension keeps one table per machine, its last word alone, in the engine's memory: the shares, the ports declared public, and the entries owed a removal. Only an entry served on the same port, in the same mode, to the same target as Spwn set it is ever taken back; a beat forgets a share whose entry is gone and never serves one again by itself.

## Consequences

- A share an agent runs without `--to public --confirm public` never reaches the internet.
- A paired Mac shares to the private network and never to the internet, until a far caller can give a word.
- The private and public shares are proved only on the model of `tailscale`, whose signed-in answers are a hypothesis until a real run on a node of the owner's attests them.
- A port of a guest carried to its Mac's tailnet needs a concept of the API that reaches two machines, and is owed.
