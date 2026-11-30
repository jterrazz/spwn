# step

One thing to do on a machine, shown before it is run, with the files it may change or the reason it cannot say them.

It holds one type, `Step`: the words a person approves, the command run once approved, whether it claims to be an admin step that runs as root, and its writes. A step is built by `Writes`, which names every file it may change (none is a step that changes no file), or by `WritesUnknown`, which says why its writes cannot be said; no field of it is open, so there is no third way. A step answers nothing and runs nothing: the core shows it and runs it once approved. Extensions and plugins never import this brick: each is handed `Step` and its two constructors by its own API.
