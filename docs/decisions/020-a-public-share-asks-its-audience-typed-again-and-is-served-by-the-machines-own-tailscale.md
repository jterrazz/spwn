# ADR-020: A public share asks its audience typed again, and is served by the machine's own Tailscale

**Status:** Proposed
**Date:** 2026-11-30

## Context

A share of a port decides who can reach a program: the machine itself, your private network, or anyone on the internet. A share left open after its program ended, or taken back from another program that serves the same port, is a mistake nobody sees.

## Decision

- A private or local share asks no word. `--confirm` with it is bad usage. A share that names no audience is private.
- A public share asks its audience typed again, `--confirm public`: the word names the audience, never the port, which any caller that knows the port would type. `--yes`, another word, or no word serves nothing.
- A share beyond the machine goes through the Tailscale of the machine it names, by its command line alone: `serve` for the private network, `funnel` for the internet on the first free of 443, 8443 and 10000. No plan of root is declared: on Linux you make the machine's user Tailscale's operator once, and a share is refused in Tailscale's words until then.
- The extension keeps one table per machine in the engine's memory: the shares, the ports declared public, and the entries owed a removal. Only an entry served on the same port, in the same mode, to the same target as Spwn set it is ever taken back. A failed removal is owed and tried again at each beat. A beat forgets a share whose entry is gone and never serves one again by itself.

## Consequences

- A share an agent runs without `--to public --confirm public` never reaches the internet.
- A caller that can give no word, a paired Mac, shares to the private network alone.
- Sharing a port of a guest on its Mac's Tailscale needs a concept of the API that reaches two machines, which does not exist.
