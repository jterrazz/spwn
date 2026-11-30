# acceptance

The built program on a real machine, story by story, before a release.

## Owns

- The stories that cross the whole program as a person meets it, on a real machine, and the gates that run them.
- `pending.txt`: every story written whose real run has not passed yet; a line leaves it when one does.

## Never

- Imports the code of the program: it runs the built binary and the application.
- Runs on a Mac or an account of the owner: the new engine's own guests live in its test account.
- Is run by the gate: a release waits for it.

## What is here

```text
specs/acceptance/
  <brick>/<story>.md     one story: where it runs, what is given, what is done, what is expected
  pending.txt            the stories no real run has passed yet
```

## Pending

Each case is owed on a real machine of the system it names, and stays a line here until its attestation has run there and passed.

- **macOS: a link out named by a case variant of its name is never reached through.** A project holds `Out`, a link to a folder outside; `machinefile plan dev --file out/Machinefile`, and the door's `Read` and `Write` of `out/…`, `OUT/…` and `oUt/…`, are each refused as `system.link` or `system.no-folder`, and nothing outside is read or changed. A case-sensitive folder cannot fail it, so Linux proves nothing. Attestation: the case told by the built program in a project on the case-insensitive APFS volume of a throwaway macOS guest, its exit status and its output written beside this line.

## Not here yet

- The runner: each story is run by hand in the new engine's test account (the REAL lot), and no rule yet holds `pending.txt` to the stories.
