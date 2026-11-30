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

## Not here yet

- The runner: each story is run by hand in the new engine's test account (the REAL lot), and no rule yet holds `pending.txt` to the stories.
