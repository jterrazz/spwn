# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

## Owns

- The one running copy of the composed program, started by the desktop app as its child with `spwn-next internal engine`, the hidden entry of the command line.
- Its life: it lives while the stdin its parent holds stays open, and ends at the end of that stream or on SIGTERM, so it dies with Spwn Next whatever way Spwn Next ends.
- Its place: the socket `engine.sock` in the folder of the program's state, `spwn-next` under `XDG_STATE_HOME` or `~/.local/state` (`SPWN_ENGINE_SOCKET` sets another, in a folder named `spwn-next` or refused), bound 0600 in a folder 0700, and the lock `engine.lock` beside it, opened through no link, taken before the bind, and holding its pid once nothing refused the engine. A second engine is refused that lock, says the pid that holds the socket, and removes nothing. A socket that still answers at its place is another's, and anything there that is no socket is left too: the engine is refused and leaves it as it is; it removes only a socket that answers nobody.
- Its own folder by what it is, never by its name alone: a link on the way from the root of state to its socket, or a folder that resolves into the state of another program, the released Spwn's first, refuses it before any effect.
- The calls it answers through that socket, one connection per call, one call at a time, a watch beside the others; the wire is `core/kernel/command`'s.

## Never

- A launch item, a listening port, or a file outside its own folder.
- A program started by itself: what it runs goes through the core.
- A start from the terminal: the command line asks it, and says that Spwn is not open when no engine answers.

It is no brick: what holds the parts of the program is the zone `core/engine`, which this face runs with the spaces `core/core.go` hands it. Its folder and its lock are still written here, until `core/engine/system` is the door they go through.
