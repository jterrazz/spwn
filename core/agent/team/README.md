# team

The teams of a project, each a file, and the agents that belong to each.

A team is laid as the Library lays a kind: one file, `teams/<name>.yaml`, which opens with `kind: team` and holds its `title`, its `summary` and its `color`; no command writes it. Its agents are those whose file names it, asked of the agents through `agents.list`. Every read goes through the door, `core/engine/system`.

```sh
.artifacts/go/spwn teams list
.artifacts/go/spwn teams show core
```

## Read it in five minutes

1. `contract/teams.go`: the two calls and every way they fail.
2. `internal/domain/team.go`: what a name is, which file of the folder is a team, and what its file holds.
3. `internal/application/teams.go`: the teams read through the door, their agents asked of `agents.list`; the file is read through its gateway, filled by `internal/infrastructure/manifest`, the one place of the brick that speaks YAML.
4. `composition.go`: `Compose` receives the calls the brick may ask, the folder the Library keeps your own files in, the door and `Whose`, which says the project the folder is: `teams.list` names it inside one, and none outside.
5. `specs/`: every declared outcome on a project of its own through the real door, and a name that is not one name.

## Owns

- A team, its file, the calls `teams.list` and `teams.show`, and every error code that starts with `team.`.
- Who belongs to a team, as the agents say it: it asks `agents.list` through the contract of `core/agent/agent`.

## Never

- A file reached outside the door: no link is followed.
- A file written: a team is the person's file, and no command writes it.
- Who leads a team and who may ask whom: owed, with the run half of the agents.
- The project, which is a brick of the OS space above.
