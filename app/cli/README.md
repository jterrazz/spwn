# cli

The command line of the program: one binary, every command derived from a call.

Its commands are one list, [the commands](../../docs/reference/commands.md), generated. `spwn <noun> <verb>` is the call `<noun>.<verb>`, name for name: a command of the program is a line of `commands.yaml`, and the few whose call has another name are one table of exceptions in that file, each with its reason. A command of an extension is not written here at all: an extension declares a call under its own noun and says, in its manifest, how the call is commanded.

## The shape it takes

Only `main.go` and the two declarations exist. The folders below are the plan, each held by a rule the day it holds a file:

| Folder                               | Is                                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| application / gateway                | what the command line needs from outside, as types: the engine it asks, the terminal it prints on             |
| application / command                | the parsing: the words typed become one call, its inputs and its options; it words nothing                    |
| presentation / ui                    | the generic UI: rows, marks, a header, a question; it knows no noun and imports nothing of this tree          |
| presentation / presenter             | one presenter per document: handed the answer of a call, it says what is drawn; it imports contracts alone    |
| infrastructure / outbound / engine   | the connector: the socket of the engine, and the refusal when Spwn is not open                                |
| infrastructure / outbound / terminal | who reads, detected once: a person or a pipe; it writes what a presenter said, and is the one place that does |
| infrastructure / outbound / data     | `--json`: the document the call answered, written as it is; it imports nothing that draws                     |
| infrastructure / inbound / hidden    | the entries a program runs and no person types, under the one noun `internal`                                 |

A command crosses them in one direction: the words are parsed, the call is asked through the gateway, its document is handed to its presenter, and an adapter writes. What parses knows nothing of what draws, an adapter knows no presenter, and what reaches out is never started by what comes in. The generic UI and the presenters answer values and do no input and no output.

`--json` is drawn from the data, never from the drawing: the document a call answered is the contract a program reads, and what a person sees is not serialised. Three things the command line had before are taken back as outline, and written with the first presenter: the citation under an answer, which says where it was read; the tones of a row, picked by the adapter and never by a presenter; and one output for a failure, the same in the three ways of reading.

## What an option is

No command declares an option that is machinery. A call says what it does, in the `brick.yaml` of its brick or the manifest of its extension, and the option follows:

| The call is marked | The command takes | And refuses with                           |
| ------------------ | ----------------- | ------------------------------------------ |
| `plans`            | `--plan`          |                                            |
| `confirms`         | `--yes`           | `needs-confirmation`                       |
| `names`            | `--confirm`       | `needs-confirmation`                       |
| `fans`             | `--all-machines`  | `one-machine-or-all`                       |
| `watches`          | `--watch`         |                                            |
| `terminal`         |                   | `needs-terminal`                           |
| `far`              |                   | nothing: every other call is local         |
| nothing closed     |                   | `not-open`, unless the command is `closed` |

`--json`, `--quiet`, `--on`, `--help` and `--version` are taken by every command. The inputs of a call, and an option only one call has, are the shape of that call, read from its contract.

## Owns

- `main.go`: it composes the program, hands its calls to the machinery of commands, and exits with the status of the call.
- The refusal to start: a program that cannot be composed, or whose configuration is wrong, says why and runs nothing.
- `commands.yaml`: every command no extension gives, with the group of the help it is listed in, and the table of exceptions.
- `messages.yaml`: the sentences the command line says by itself, when no call answered, and its exit statuses. An entry holds the sentence word for word, or says it is owed.
- The stories, under `specs/stories/`: documents of `@jterrazz/test`, one `*.spec.yaml` per story, each a list of runs of the built program with the exit status and the output it asserts. A story counts when it has that shape and asserts something. One is owed per command, per option and refusal its marks give it, per message, per exit status and per failure a call declares; what has none is a line of the pending list beside them, which only shrinks.

A sentence that is not in `messages.yaml` belongs to the unit whose call declares it, as a failure or a finding: it is written in that unit's contract, and owes a story like any other. The stories of an extension live in the folder of that extension.

## Never

- A command written by hand for an extension: its name, its help and its errors come from the declaration of a call.
- A rule or a document: they belong to the unit that owns the noun.
- A sentence formed in its code, anywhere in this folder: it comes from a call, or from `messages.yaml`.
- A second detection of who reads: one place decides between a person and a program, and no option picks the colours.
- A call named `internal`: what a program runs starts a process or carries a stream, and nothing reaches it through the engine.
- A drawing serialised: `--json` is the document of the call.

## What is a seed here

- The machinery of the kernel still wants two words and a machine first: a bare noun, `--on`, `--plan`, `--confirm`, the exit status 3 and the header of `spwn use` are declared here and written nowhere.
- No story is written: every command, option, refusal and sentence is a line of a pending list.
- The inputs of a command and the options one call alone has are not declared in a form a rule reads.
