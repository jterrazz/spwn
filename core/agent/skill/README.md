# skill

The skills of a project, each a file an agent is given.

A skill is laid as the Library lays a kind: one file, `skills/<name>.yaml`, which opens with `kind: skill`, says its `summary` and holds its `instructions`. Every read and write of it goes through the door, `core/engine/system`.

```sh
.artifacts/go/spwn skills create paper-reading
.artifacts/go/spwn skills show paper-reading
```

## Read it in five minutes

1. `contract/skills.go`: the four calls and every way they fail.
2. `internal/domain/skill.go`: the rules with nothing running: what a name is, which file of the folder is a skill, and the text a new one starts from.
3. `internal/application/skills.go`: the skills kept as files through the door: a skill is written where no name is, never over one, and removed only as it was read.
4. `composition.go`: `Compose` receives the folder the Library keeps your own files in, the door and `Whose`, which says the project the folder is.
5. `specs/`: every declared outcome on a project of its own through the real door, and the attacks: a name that is not one name, a link at a skill or at its folder.

## Owns

- A skill of a project, its file, and the kind `skill` of the store.
- The calls `skills.list`, `show`, `create`, `delete`, and every error code that starts with `skill.`.
- What a name is: lowercase ASCII letters, digits and dashes, starting with a letter, at most 63, and no verb of `skills`, read by its letters before any file is opened.

## Never

- A file reached outside the door: no link is followed, a folder of another owner or open to others is refused.
- A file written over: `create` lands where no name is, and `delete` removes the file it read, never one swapped in since.
- A file that is no skill: a file that does not say `kind: skill`, a file of another ending and a hidden file are not listed and not reached.
- The project, which is a brick of the OS space above; an extension writes no skill, since the skill of a call is generated from its declaration.

## What is a seed here

- Your own folder is the folder the engine was composed in, as the Library's is, until the setting that names one comes; inside a project the skills there are the project's and `skills.list` names it, outside one they are yours.
