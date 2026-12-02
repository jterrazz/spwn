# flow

Steps that run in order without a person, each one resumable, over a project folder.

## Contract

- Owns: a flow, its steps, the record of where a run stopped, and the rule of what resumes.
- Imports: `core/kernel`.
- Imported by: a program, which lists it; no brick.
