# cli

The command line of the program: one binary, every command derived from a call.

Its commands are one list, [the commands](../../docs/reference/commands.md), generated. `spwn <noun> <verb>` is the call `<noun>.<verb>`, name for name: a command of the program is a line of `commands.yaml`, and the few whose call has another name are one table of exceptions in that file, each with its reason. A command of an extension is not written here at all: an extension declares a call under its own noun and says, in its manifest, how the call is commanded.

## The shape it takes

Every folder below holds code but the last, which is still the plan. Each is held by a rule:

| Folder                               | Is                                                                                                                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| application / gateway                | what the command line needs from outside, as types: the engine it asks, the outputs it answers on                                                                                                               |
| application / command                | the run: `--json` picks the output, the engine is asked, and its answers and its refusal are handed on; it words nothing                                                                                        |
| presentation / ui                    | the generic UI: a heading, fields, a table, lines and a refusal, with tones and marks; it names no noun                                                                                                         |
| presentation / presenter             | handed the answer of a call, it says what is drawn; it imports contracts and the pages of the kernel alone                                                                                                      |
| infrastructure / outbound / engine   | the connector: the socket of the engine, and `gateway.Closed` when nothing answers on it                                                                                                                        |
| infrastructure / outbound / terminal | who reads, detected once per stream: a person or a pipe; it writes the generic UI, and is the one place that does; the seat of a person, who is asked a value and handed an editor; the scripts of `completion` |
| infrastructure / outbound / data     | `--json`: the document the call answered, in its envelope, written as it is; it imports nothing that draws                                                                                                      |
| infrastructure / outbound / uses     | the machine each terminal chose with `use`, one file per terminal in the folder of the state, through the files' door                                                                                           |
| infrastructure / inbound / hidden    | the entries a program runs and no person types, under the one noun `internal`                                                                                                                                   |

There are three kinds of presenter. `blocks.ts` draws any page of `core/kernel/page`, so every page of an extension is drawn with no line here; a call of the core whose document is no page, and is drawn otherwise than as it is, has its presenter in the table of `presenters.ts`, one file per noun; any other document is drawn as it is, key by key, by `document.ts`, so the text of a command never prints the JSON of `--json`.

A command crosses them in one direction: the words are parsed, the call is asked through the gateway, its document is handed to its presenter, and an adapter writes. What parses knows nothing of what draws, an adapter knows no presenter, and what reaches out is never started by what comes in. The generic UI and the presenters answer values and do no input and no output.

`--json` is drawn from the data, never from the drawing: the document a call answered is the contract a program reads, and what a person sees is not serialised. A presenter decides nothing, no order, count, comparison or time, so the three outputs of one document say the same thing. Three things the command line had before are taken back.

- **The tones of a row** are a closed list in `messages.yaml`, each with what it means. A presenter names a tone and never a colour: an escape of the terminal is written by `infrastructure/outbound/terminal` alone, and refused everywhere else in this folder.
- **One output for a failure.** A person reads the sentence of the failure and its repair, word for word as the unit that declares it wrote them, and the command exits with the status of its type. A person never reads a code: the code is what a program matches, and `--json` alone carries it. A story that prints one without `--json` is refused.
- **The citation under an answer** says where a person can look and see the same thing. It stays an outline with no rule. A citation is a command a person can run to read the same thing, which needs no page, or a page of the desktop app, named as its entry of the tree names it (`machine/dev/example`, from `navigation.read`). Its place on the wire is reserved: what `--json` prints is one envelope, `{data, citation, machine}`; `citation` is null until one is printed, and `machine`, the machine `--on` or `use` named, is null when none was: the three keys are always written.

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

`--json`, `--quiet`, `--on`, `--help` and `--version` are taken by every command.

## What a command takes

What a command takes beside those is what its call takes, and the unit that owns the call declares it once: a brick under `inputs` in its `brick.yaml`, one entry per call and an empty one for a call that takes nothing; an extension in the entry of its command; a command that is no call in `commands.yaml`. The options of the command and the fields the desktop app draws for the same call are both derived from that declaration, with what the call acts on, whether it asks before it runs and what it refuses with, which its marks say.

| An input says | With                                                                                       |
| ------------- | ------------------------------------------------------------------------------------------ |
| `name`        | lowercase letters, digits and dashes; never an option a mark offers or every command takes |
| `as`          | `argument`, `option` or `switch`                                                           |
| what it holds | one of `of`, a noun whose list answers the name; `takes`, a closed kind of value; `among`  |
| `required`    | the call is refused without it; a required argument never follows one that is not          |
| `many`        | it is given once per thing named; only the last argument is                                |
| `owed`        | a written call is declared with it and does not read it yet                                |
| `subject`     | it names what the call acts on: one per call, a name of a noun                             |
| `default`     | what it holds when nothing is given; never on what is required                             |
| `without`     | the options of the same call it is never given with                                        |
| `shape`       | the document a `json` value is, `<noun>.<document>`; a `json` value always names one       |

A `secret` is a kind of value given as an option alone, asked for and never shown. A call marked `names` asks the name of its subject to be typed again. Beside its inputs a call lists the failures it refuses with, under `refuses`: a failure belongs to the call that gives it, and a typed action shows the ones of its own call. Every call writes the entry, and a call that refuses with nothing of its own writes it empty: a rule refuses a call that does not say.

A call marked `confirms` or `names` declares its question, under `questions` in a `brick.yaml` and as `Question` in the entry of an extension's command: its `title`, which ends with a question mark, its `detail`, what the call does in one sentence, and what it `loses`. A call that asks nothing says none. The desktop app reads them from `app/desktop/src/composition/questions.generated.ts`, written from the declarations.

A call that is written is held to all of it by a proof: it reads what its declaration says, name for name, it refuses with what its declaration lists, and what the declaration adds is marked `owed`.

A value of kind `text` is still free: it says nothing of what the text is, and a field is drawn for it with no check.

## Owns

- `main.go`: it composes the program for the declarations of its calls, wires the engine, the terminal and the data adapter, and exits with the status of the call. It sends `doctor` the PATH of this terminal as `--path`, so the doctor judges the caller's PATH whichever process answers. `use` is no call of the engine: like `open`, the command line answers it itself, open or closed, by the declaration `engine.use`, in `application/command/use.go`, and keeps the machine of each terminal in `infrastructure/outbound/uses`, never touching the engine's folder lock. A terminal is named by its session, read through the system door: the id of the session and the device of the terminal that controls it (`infrastructure/outbound/terminal/session.go`), so two terminals keep two machines, a subshell shares its terminal's, and the key `terminal` of the section `cli` may name it instead. A command that runs in no terminal has no `use`: it runs on This Mac, bare `use` says so, and a machine named is refused. Each `use` that writes takes away the choice of every terminal whose session is gone. A command whose call acts on a machine, typed with no `--on` nor `--all-machines`, first reads which machine this terminal chose, and when it chose one, is sent it as `--on` and says it on the stream of refusals, the sentence `working-on` in the accent to a person and `working-on-plain` to a pipe, so standard output is what `--on` prints; its `--json` envelope names the machine. A rename of a machine rewrites, in the engine, every choice that names it; one it could not rewrite finds the rename in `renamed.json` beside the choices, so the command first says `use-renamed`, rewrites the choice, and runs on the new name. For the hidden `internal engine` it runs the engine, and tells what refused it as a command tells a refusal.
- `infrastructure/outbound/engine`: the connector, the one place of the command line that opens the socket. Every call crosses it under the declaration composed here, by the wire of `core/kernel/command`. With no engine answering, a command that names a call is `gateway.Closed`, and the command line says the sentence `not-open` of `messages.yaml` and exits 3, before any call; a command no call answers, owed or not written, is `command.unknown` from the table of calls alone, engine open or not; `--help` and the bare program answer from the declarations alone. With no engine, a command declared `closed` is asked of `Alone`, the calls the program answers by itself: `memory dump`, read by the memory as its README says, `doctor` and `logs`, which read the folder of the program's state and write nothing, and `uninstall`, which refuses while an engine answers. `Alone` routes the words by every call of the program first, and recalls, so takes the engine's lock shared, only for a call the program says it recalls; any other `closed` command still says `not-open` and touches nothing. With an engine open, the engine answers them all.
- `application/command/local.go`: `completion` and `preferences edit`, two more commands no engine answers, read by their declarations `engine.completion` and `preferences.edit`, so both work with Spwn closed. `completion <shell>` prints, on the standard output alone, the script of `zsh`, `bash` or `fish`, each a template of `infrastructure/outbound/terminal/completion/` filled with one table of offers: the next words of the commands typed so far, then, once they name a command, its flags, every command of `commands.yaml` but the hidden ones and every command an extension gives (`terminal.Typed`); a shell with none is `engine.no-shell`, and Spwn never edits a file of the shell, the owner adds the line himself. `preferences edit` opens the owner's preferences file in the editor his `EDITOR` names, `vi` with none, run at his terminal through the system door's `Attended`, handed the few variables of his environment an editor needs; with no person at the terminal it says `needs-terminal`, exit 2, before anything runs, and Spwn writes nothing of the file nor of its folder. `init` refused `setup.unnamed` with a person at the terminal asks the name once, by the help its call declares for `--name`, and asks the call again with it; with no person there, or nothing typed, the refusal stands.
- `infrastructure/outbound/desktop`: the one adapter that starts Spwn Next, for `open`, which is no call, as `use` is none: it runs the program the key `desktop` of the section `cli` names, macOS's `open` by default, with the name its key `app` gives, hidden and in the background with `--background`. It asks no engine, and says `opening` once the app was asked, or `not-opened` with what refused it.
- The refusal to start: a program that cannot be composed, or whose configuration is wrong, says why and runs nothing.
- `commands.yaml`: every command no extension gives, with the group of the help it is listed in, and the table of exceptions. `main.go` embeds it and reads two things of it at run time, through `infrastructure/outbound/terminal`: the exceptions, so `spwn reset` is the call `memory.reset`, and the commands declared `closed`. Beside its own call a command asks the calls of its noun under `also`; a call of another noun goes under `asks` with why, and that never makes the call commanded.
- `messages.yaml`: the sentences the command line says by itself, when no call answered, the words it draws inside what it says (`repair`, which leads a repair at whatever status), its exit statuses and its tones. A message holds the sentence word for word, or says it is owed; a word holds itself and what it leads, and is told by any run that prints it without `--json`.
- The stories, under `specs/stories/`: documents of `@jterrazz/test`, one `*.spec.yaml` per story, each a list of runs of the built program with the exit status and the output it asserts. A story counts when it has that shape and asserts something. One is owed per command, per option its marks or its inputs give it, per refusal, per message, per exit status, per failure a call declares and per finding a check answers; what has none is a line of the pending list beside them, which only shrinks. A command is told by a run that asserts what it prints, never by a status alone.
- `specs/runner/stories/stories.test.ts`, and the oracle's `__legacy__/go/app/cli/specs/runner_test.go` it ports: every story is run through the one runner and the home it hands: no document names an `env` or a `serve` that would win over it, and no other code sits among the stories.
- `__legacy__/go/app/cli/specs/forms_test.go`: each presenter, and `blocks.go` on a page, said plain and to a person carries every cell of its view in its order and every value `--json` writes, so the three outputs of one document say the same thing.

A sentence that is not in `messages.yaml` belongs to the unit whose call declares it, as a failure or a finding: it is written where it is declared, as a text a rule reads, and owes a story that asserts its words. The stories of an extension live in the folder of that extension.

## Never

- A command written by hand for an extension: its name, its help and its errors come from the declaration of a call.
- A rule or a document: they belong to the unit that owns the noun.
- A sentence formed in its code, anywhere in this folder: it comes from a call, or from `messages.yaml`.
- A second detection of who reads: one place decides between a person and a program, and no option picks the colours.
- A call named `internal`: what a program runs starts a process or carries a stream, and nothing reaches it through the engine.
- A drawing serialised: `--json` is the document of the call.

## What is a seed here

- A bare noun and `--confirm` are declared here and written nowhere. A word that stands alone is a call of the engine unless the table of exceptions names another, and the exit status 3 is written.
- A few stories are written, among them `machinefile apply` refused a file the project does not hold, a closed `status` and `not-open` for `machines list`, the terminal with no engine, and the first of `journal show`; every other command, option, refusal and sentence is a line of a pending list. The cli specification of `@jterrazz/test` runs each story against the built program, through `specs/stories/cli.specification.ts`, which this folder declares as a member of the workspace ([ADR-002](../../docs/decisions/002-the-stories-of-the-command-line-run-on-the-cli-specification.md)). The program, and the stand-in of Spwn Next every story runs through, are built and placed once a run by the global setup the `cli` project declares, `specs/__setup__/stories.global-setup.ts`, never by the runner, which every worker loads. A story whose ground holds the fixture `open` runs each command with an engine open in its home, held by that stand-in, and closed after the command; any other runs with Spwn Next closed.
- What a machine follows is a book of the engine's memory, which `machinefile follow` writes and no fixture plants, and no story runs `machinefile follow` yet. So no story reaches a machine that follows a file: `machinefile.follows-another`, and a switch the followed file names or holds wrong, wait in the pending list. The bricks prove them, in `__legacy__/go/core/machine/machinefile/specs` and `__legacy__/go/core/engine/engine/specs/switches_test.go`, and `__legacy__/go/app/cli/specs/refusals_test.go` draws them. That a switch deletes nothing an extension holds is proved on the specimen, in `__legacy__/go/core/specs`.
- The program answers to `spwn-next`, the name `core/kernel/configuration` gives it until the swap, and the sentence `not-open` says it through `{program}`, which the terminal adapter fills: `spwn-next open`, a command that is not written yet.
- An input a written call is declared with and does not read is marked `owed`.
- No story sets the terminal a command runs in, since none names an `env`: what `spwn use` keeps and the header of what it redirects are proved by `__legacy__/go/app/cli/specs/use_test.go`, and over the built program by `__legacy__/go/app/specs/use_test.go`; their sentences wait in the pending list.
