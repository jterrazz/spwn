# ADR-013: Spwn is installed by a script and taken away by its engine

**Status:** Proposed
**Date:** 2026-11-30

## Context

A person needs a way to get the program, a way to a newer one and a way to remove it. The way in must not touch another Spwn on the same Mac, and the way out must not take what is not its own.

## Decision

- `scripts/install/install.sh` installs one channel, Spwn or Spwn Next. It runs without sudo and writes only into your home: the app goes in `~/Applications`, held to the release's sums before anything of it runs, and one link in `~/.local/bin` points to the program inside it. An app or a command already there stops the script before anything is fetched.
- Spwn does not update itself and asks no page for a newer version. A newer release is [installed over a moved one](../../README.md#install).
- `engine.uninstall` is answered with Spwn closed, and refuses while an engine answers. It first says what it will take away. It takes the link, only when that link points into the app, the folder of the program's state and its caches, the block it wrote in the ssh configuration, every item of the channel's own service in the keychain, and the app, only from `~/Applications` and only when its signature holds and names this channel.
- It keeps the disks of the machines and your preferences, says where they are, and names everything else it left, a file another program put at the link's name included.

## Consequences

- A sum proves that the bytes are the release's, not who built them, as [ADR-004](004-a-release-installs-only-what-a-checksum-vouches-for.md) says. The signature proves who built them.
- An app in `/Applications` is left for you to remove.
- An uninstall names one channel's own places only, so Spwn and Spwn Next can lie on one Mac and either can go.
