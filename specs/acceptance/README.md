# acceptance

The built program on a real machine, story by story, before a release.

## Contract

- Owns: the stories that cross the whole program as a person meets it, and the gates that run them.
- Imports: the built binary and the application, and nothing of their code.
- Imported by: nothing; a release waits for it.

## Pending

Each case is owed on a real machine of the system it names, and stays a line here until its attestation has run there and passed.

- **macOS: a link out named by a case variant of its name is never reached through.** A project holds `Out`, a link to a folder outside; `machinefile plan dev --file out/Machinefile`, and the door's `Read` and `Write` of `out/…`, `OUT/…` and `oUt/…`, are each refused as `system.link` or `system.no-folder`, and nothing outside is read or changed. A case-sensitive folder cannot fail it, so Linux proves nothing. Attestation: the case told by the built program in a project on the case-insensitive APFS volume of a throwaway macOS guest, its exit status and its output written beside this line.
- **macOS: an agent is reached only by the name its folder has.** A project holds `agents/Neo/agent.yaml`; `agents show neo` and `agents delete neo --yes` answer `agent.not-found`, the door's `List` and `Discard` of `agents/neo` answer `system.no-folder`, and `agents/Neo/agent.yaml` keeps its bytes. A case-sensitive folder cannot fail it, so Linux proves nothing. Attestation: the case told by the built program in a project on the case-insensitive APFS volume of a throwaway macOS guest, its exit status and its output written beside this line.
