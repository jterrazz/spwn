# effect

What a plugin of the store does that its document cannot say, as steps that are shown before they are run.

It holds two types: `Step`, one thing to do with the words a person approves, marked `Root` when it claims to be an admin step that runs as root, a claim that holds only where the manifest of its plugin says `needs: sudo`, or where an extension runs through its handle a program it names in `Admin`, and `Effect`, the steps a value takes and the steps that take it back. An effect answers steps and runs none. A plugin never imports this brick: it is handed both types by the plugin API, `core/plugin`, as an extension is handed `Step` by its own.
