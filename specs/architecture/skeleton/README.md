# skeleton

The laws of the skeleton, each one a Go test over the declarations of the tree, proved to bite on a fixture that breaks it.

| Law      | Refuses                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| Shape    | a README that is not the title and the one-sentence purpose, a name the anatomy does not know              |
| Empty    | a file in a brick declared `empty`, a brick declared `live` with no code                                   |
| Borders  | a need outside the zone order, a primitive that needs a primitive, a cycle, an import the needs do not list |
| Apart    | an import of today's trees, an unlisted library, a `replace` in `go.mod`                                   |
| Owners   | a `today:` path that does not exist, is listed twice, or is the skeleton's                                 |
| Layout   | an import that goes rightward in `contract <- domain <- application <- infrastructure <- composition`      |
| Skill    | a `skill/SKILL.md` that is not what its brick's declarations generate                                      |

Run them with `make skeleton`, from the root.
