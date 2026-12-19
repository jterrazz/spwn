# sandbox

The closed place agents work in together, kept as a file of the project: made, renamed, read and removed.

## Owns

- A sandbox, its name, the machine it is on, which `--on` names to each of its commands, the agents it holds, the one that leads, and the folders of the machine it shares; the file `sandboxes/<name>.yaml` of a project, `kind: sandbox`, written and removed through the door of `core/engine/system` alone ([ADR-018](../../../docs/decisions/018-a-sandbox-is-a-file-of-the-project.md)).
- The calls `sandboxes.list`, `show`, `create`, `enter`, `logs`, `edit`, `delete`, and every error code that starts with `sandbox.`.

## Contract

- Imports: `core/kernel` and the contract of `core/engine/system`. Whether an agent is one of the project is asked of the agent brick by the program, which hands the answer.
- Imported by: a program, which composes it; the command line says `sandboxes`.
- For an extension: what crosses into a sandbox from the host is an extension, one per crossing.

The word is sandbox. It replaces two words the product no longer says for the same place, and no name of this tree keeps either.

## Never

- A container or an image: the machine is the wall around the agents, and a sandbox is the place they share on it.
- A file written over: a new sandbox and a new name land where no name is, and a delete asks its name typed again.
- A sandbox entered on a machine the released Spwn still holds: `sandboxes enter` says it acts (`Acts`), so the core refuses it there before this brick is asked (`extension.released`). Its other calls write the project's file alone and touch no machine.
- A folder of this Mac shared for a paired Mac: a `create` asked over the link that shares a folder with no `--on` names a path of the Mac that answers, and is refused before it runs (`link.local`); on a machine it names, it is answered.

## What is a seed here

- Nothing starts an agent in a sandbox yet: that is `agents start --sandbox`, which is the agent brick's and lands with the run half of the agents (`agents start`, `stop`, `talk`, `logs`), not with these commands. So no sandbox runs, `runs` is false, and `enter` and `logs` refuse a sandbox that is there with `sandbox.not-running`.
