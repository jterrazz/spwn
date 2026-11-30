# acceptance

The built program on a real machine, story by story, before a release.

## Contract

- Owns: the stories that cross the whole program as a person meets it, and the gates that run them.
- Imports: the built binary and the application, and nothing of their code.
- Imported by: nothing; a release waits for it.

## Pending

Each case waits on the real run that attests it, and is written as a story here when that run exists.

- A folder of the door's files is reached only by the name it has, on a file system that folds case: with `agents/Neo/agent.yaml` laid, `List` and `Discard` of `agents/neo` answer `system.no-file` and `Read` of `agents/neo/agent.yaml` answers `system.no-folder`, and the file keeps its bytes. Only a file system that folds case, the Mac's APFS, can answer it otherwise, so no Linux run proves it: it waits on the real run with `SYSTEM=macos` of `specs/systems/real`, and on its row in `specs/systems/attested/macos.yaml`. The rule it holds is `exact`, in `core/engine/system/internal/infrastructure/local/files.go`.
