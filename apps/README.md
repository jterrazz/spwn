# apps

What the repository ships: the one program with its faces, and the tools that are not the program.

Spwn is one program, as a desktop application is: one version, one list of extensions, no process left behind when it is closed. So there is one folder of a program here, `spwn/`, and its faces are folders inside it. A folder beside it is something the repository ships that is not the program.

| Folder          | Is                                                                             |
| --------------- | ------------------------------------------------------------------------------ |
| `spwn/`         | the program: the core, the primitives it lists, `extensions.go`                |
| `spwn/cli/`     | its command line: the binary, every command derived from a call                |
| `spwn/engine/`  | its process: what holds the composed core while the program is open            |
| `spwn/window/`  | its window: the tabs of a machine, each drawn by the display its tab names     |
| `spwn/menubar/` | its menu bar, inside the application                                           |
| `gate/`         | a tool: the one crossing between a host and the closed place an agent works in |
| `installer/`    | a tool: the script that puts the program on a machine                          |

## Owns

- The list: which extensions a program holds, in the one file of the repository that names any, `extensions.go`.
- The faces of the program, and the tools shipped beside it.

## Never

- A rule, a document or a call: they belong to the unit that owns the noun.
- A command written by hand: every command is derived from a call.
- A display named by hand: the window draws what the generated list gives it, by the name a tab carries.
- A second program: a face is a folder of `spwn/`, and a tool links no extension.
