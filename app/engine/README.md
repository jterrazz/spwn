# engine

The process of the program: it holds the composed core while the program is open, and answers its other faces.

## Owns

- The one running copy of the composed program, started by the desktop app as its child with `spwn-next internal engine`, the hidden entry of the command line.
- Its life: it lives while the stdin its parent holds stays open, and ends at the end of that stream or on SIGTERM, so it dies with Spwn Next whatever way Spwn Next ends. A quit asked by a call ends it too, and a restart starts it again in the same process, by its own program: each takes no new call, waits for every call it took to answer, a watch ended, and leaves every machine as it is.
- Its log, `logs/engine.log` in its own folder, opened through the descriptor with no link followed, a folder at 0700 and a file at 0600 of one name, moved aside to `engine.1.log` past a mebibyte: one line per opening, quit, restart and close, and per call that failed, by its code alone. `Log` reads it with the same checks, and while it follows reads the file again every 200 ms from the last whole line it read, from its start once the file was moved aside. `Life` reads the folder of its state, a socket left there, whether an engine answers on it, and the first program of a PATH named like Spwn, and writes nothing, so the command line answers `logs` and `doctor` in its own process, Spwn open or closed.
- Its place: the socket `engine.sock` in the folder of the program's state, `~/.local/state/spwn-next`, placed by `HOME` alone, absolute, written clean, and short enough that the socket's path holds under 104 bytes, macOS's limit, or refused: no variable moves it, bound 0600, and the lock `engine.lock` beside it, taken before the bind, and holding its pid once the socket is bound and nothing refused the engine. A second engine is refused that lock, says the pid that holds the socket, and removes nothing. A socket that still answers at its place is another's, and anything there that is no socket is left too: the engine is refused and leaves it as it is; it removes only a socket that answers nobody.
- Its own folder by what it is, never by its name: made with `Mkdir`, then held by a descriptor opened with no link followed. The descriptor must say a folder, its owner's alone at 0700, whose parents, walked up by `..`, are the home's `.local/state` and `.local` themselves and then the home, none of them a folder of another program's state, the released Spwn's first, each known by its device and number. The lock is opened through that descriptor with no link followed, and must be a regular file of its owner with one name. The engine moves its process into that folder by the descriptor before anything else runs, and stays there. The socket is read and removed through the descriptor, and bound on its bare name, so no path is resolved at the bind. Its path is then checked to lead to the same file; a socket whose path does not is removed through the descriptor alone, never through the path. Anything else refuses the engine before any effect.
- The calls it answers through that socket, one connection per call, one call at a time, a watch beside the others; the wire is `core/kernel/command`'s.

## Never

- A launch item, a listening port, or a file outside its own folder.
- A program started by itself: what it runs goes through the core.
- A start from the terminal: the command line asks it, and says that Spwn is not open when no engine answers; only the calls that read, `logs` and `doctor`, are answered then, in the command line's own process.

It is no brick: what holds the parts of the program is the zone `core/engine`, which this face runs with the spaces `core/core.go` hands it. Its folder and its lock are still written here, until `core/engine/system` is the door they go through.
