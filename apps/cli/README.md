# cli

The command line of the program: one binary, every command derived from a call.

| Question                               | Start with                                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| What words can I type?                 | [Commands](../../docs/reference/commands.md) and [the name table](commands.yaml)                                                    |
| Why does a name reach this call?       | [Command construction](infrastructure/outbound/terminal/commands.ts) and [the parser](../../packages/core/kernel/command/README.md) |
| Which target receives the request?     | [Placement](application/command/placed.ts) and [reach](application/command/reach.ts)                                                |
| How does an answer look?               | [Presenters](presentation/presenter/) and [terminal output](infrastructure/outbound/terminal/terminal.ts)                           |
| How can I prove the exact interaction? | [CLI stories](specs/stories/) and [the test guide](../../docs/guides/test.md)                                                       |

## Owns

- [The executable](spwn.bin.ts), its terminal bindings and how it presents the
  program's declared calls.
- Local work such as [launching the desktop](infrastructure/outbound/desktop/desktop.ts),
  shell completions and the [use command](application/command/use.ts).

## Never

- Starts an engine for an ordinary request just because the desktop is closed.
- Changes a call's consent requirement or declares its own meaning for a flag.

## How does a command get its name?

The [program's declarations](../engine/declared.ts) supply the available calls.
The name table groups commands, gives exceptions such as `reset` for `memory.reset`
and identifies calls hidden from help. An extension supplies its own calls.
Hiding a name from help does not restrict access to the call. A call the table
lists as `untyped` has no command here: its words are unknown.
A group can give a short form. For instance, `spwn machines` and `spwn machines list`
name the same read. A name in the table alone does not install a handler.

Use `spwn machines list --help` for details. `spwn machines --help` describes
the group. [Detailed help](../../packages/core/kernel/command/usage.ts) lists the
command's own errors when declared. It leaves out shared `--on` errors.

Read flags from the [bound call](../../packages/core/kernel/call/README.md).
`--on` requires a target input and `--plan` a plan. Check each command for
`--yes` or `--confirm`. There is no general `--all-machines`, `--quiet` or
`--watch` flag. Use `--version` alone or with `--json`. The
[parser](../../packages/core/kernel/command/words.ts) rejects missing required arguments,
extra words and unknown flags. A final `words` input takes the remaining
arguments. Repeated list flags keep their order. A scalar flag keeps the last
value. Mixing its long and short forms fails. A lone `--` ends option parsing.

Keep [extension input descriptions](../../packages/core/extension/README.md) with the
owner. A mark, a question or a suggested value alone cannot enforce a check.
Never display a secret. The [desktop questions](../desktop/src/composition/questions.generated.ts)
are generated separately.

## Which machine will change?

A command that offers `--on` runs on the machine it names, else on the one
this terminal chose with `spwn use`, else on This Mac. When `use` decided,
the machine is said first on stderr, and on the terminal itself when stderr
goes elsewhere. `--json` keeps stdout to the answer and names the machine in it.

Each terminal keeps [its own choice](infrastructure/outbound/uses/uses.ts), by
its session and in this channel's folder, until the computer restarts. `use`
refuses a machine that does not exist and lists those that do. With the app
closed it keeps the name and says that it was not checked. `use -` returns to
the previous one. A new terminal starts on This Mac.
A command whose input and errors are both redirected runs in no terminal.
It ignores the choice, and `use dev` is refused there. With one of the two
still the terminal, the choice holds, in a script too, unless a wrapper such as
`setsid` opens a session of its own, which chose nothing: `--json` alone does not
make a script safe. A script names `--on` in every command.
`--all` and `--with-machines` of `spwn settings set` and `spwn settings unset` win too.
`spwn ports list --all` asks for more ports of one machine, so it follows the choice.

A choice that cannot be read, or that names a machine no longer there, stops
the call. It never falls back to This Mac by itself: `use -` or
`use "This Mac"` replaces a broken file, or one another account can write.
When the system does not tell this terminal from the others, both take away the
choice that is its own, or name the files to remove. The choice holds a name, as `--on`
does, so a machine deleted and made again under that name is followed. Renaming a machine renames it in
every choice. One that could not be rewritten follows at the next command,
which says the new name first. A new machine that takes an old name keeps it.
The [terminal specs](specs/command/chosen/)
run the executable in several terminals at once.

## What works with the app closed?

- Help, `--version`, `use` and [completion](application/command/local.ts) need no
  running app. Completion prints a script for `bash`, `fish` or `zsh`. It refuses
  unsupported shells and edits no files. The [offers](infrastructure/outbound/terminal/commands.ts)
  are the commands the help lists, the extensions' among them.
- [Open](infrastructure/outbound/desktop/desktop.ts) asks macOS to launch the
  app this very command stands in, even one never opened before. A command that
  stands in no app asks for the channel's bundle by its identifier, which macOS
  knows only once the app was opened. `--background` asks to keep it hidden.
  A failed launch stops the command. Check `spwn status` for readiness.
  A computer that is no Mac has no app to open, and is told so.
- Spwn runs [the programs you name](infrastructure/outbound/desktop/preferred.ts)
  in your `~/.config/<leaf>/preferences.yaml` alone: `editor`, and `desktop` in
  place of `/usr/bin/open`, by its path from the root. The `configuration.yaml`
  of a folder names none. A program named as `desktop` other than
  `/usr/bin/open` is handed the bundle's identifier, since it may open the app
  of another Mac.
- `preferences edit` requires all three streams to be terminals. It runs the
  editor your preferences name as `editor`, else `/usr/bin/nano`, on that
  file, through a link if one stands there. Spwn makes the folder and never the file.
  `$EDITOR` is not read: while the default stands, the command says which editor
  opens and the file that names another.
- `editor: code --wait` in your preferences is enough. The name is looked for
  [once](infrastructure/outbound/desktop/editors.ts) on your `PATH`. The path found
  is said and kept in Spwn's state, so another `code` never takes its place. When
  that path is gone the command says so and opens `/usr/bin/nano`. A name found
  nowhere is refused.
- The [editor adapter](infrastructure/outbound/terminal/seat.ts) uses no shell and
  hands over at most `HOME`, `TERM` and `LANG`. `spwn preferences show` says which
  lines Spwn cannot read.
- What the editor saved is kept. The command says so when the editor failed after
  it changed the file, or left it empty.
- A command that waits for a name after `--confirm`, as `spwn machines delete dev`,
  says what goes and [asks for the name](application/command/questions.ts) once.
  A doubt about the guest is said in that same question. Another name, or none,
  changes nothing and ends 2. `reset`, `uninstall` and a public `spwn ports share`
  ask for their word the same way, and show it. In a pipe, with `--json` or with
  `--plan`, nothing is asked.
- A command that waits for `--yes` says what it does and asks for the word yes,
  once, in the same place. Another answer, or none, changes nothing and ends 2.
- What was typed or pasted before a question never answers it. A command that
  waits for a name, a word or a yes then asks nothing, says why and ends 2.
  `init` drops it and asks for its name. Once the question is on the screen, a
  line is the answer, pasted or not, when Enter ends it.
- Some questions carry a mark of what they showed, as those of `spwn automations remove`,
  `spwn storage erase` and a public `spwn ports share`. When it changed before the
  answer, nothing runs and the command says what is there now. A `--yes` or a
  `--confirm` given with the command carries no mark.
- `init` with no `--name` asks a person for it once. In a pipe, with `--json` or
  with `--plan`, it is refused and names the option. Three terminals do not tell
  a person from an agent in a pane: an agent gives `--name`, or `--json`, and
  writes the preferences file itself. Control-C ends the question with exit 130.
- [Status, doctor, logs, memory dump and uninstall](../engine/alone.ts) have handlers that can
  answer without the engine. A status read can report `open: false` successfully.
  Uninstall requires the engine to be closed and still checks confirmation.
- When no engine is listening, ordinary calls such as `spwn machines list`
  report the closed app and exit 3. `spwn memory dump` reads the
  [saved rows](../../packages/core/engine/memory/README.md#can-i-inspect-rows-with-the-engine-closed)
  itself. The [socket adapter](infrastructure/outbound/engine/engine.ts)
  can reject an unknown command from the declarations alone with exit 2.
  See [closed command cases](specs/command/closed/).

### And in a machine?

The same command asks the engine of the Mac, through the
[door of the machine](../../packages/core/machine/machine/README.md#how-does-a-machine-ask-spwn).
It is in a machine when the socket `door/engine.sock` is in its state folder, open to its user alone. The
folder alone is no sign: an engine keeps its own library there. In a machine, `spwn open` opens nothing, and no
engine is started. A Mac that stays [silent for twenty seconds](infrastructure/outbound/engine/patient.ts)
ends the command with exit code 3.

`spwn machines exec` and `ssh` run the `ssh` of the machine, which starts `spwn internal pipe` to go
[through that door](infrastructure/outbound/engine/through.ts). `spwn machines cp` is a call like any other.

A Spwn installed in that machine keeps working: its app asks the engine beside it, on `engine.sock`.
The command `spwn` asks the Mac as long as the door is there, and that engine when there is none.
See the [two engines of one machine](../engine/specs/whole/facts/guest.test.ts).

## What does doctor check?

[Doctor](../../packages/core/engine/engine/internal/application/doctor.ts) can report
a state folder it does not own. With a search path it can also flag a missing
command or another program found first. The CLI sends its own `PATH` unless
you supply `--path`. An empty path skips that check.

With the engine open, a failure to list machines can flag the hypervisor.
While Spwn still prepares Tart, a `note` says so and it is no finding.
With it closed, doctor can report a stale socket and the closed app. It
skips the hypervisor check. A successful exit can still carry findings.
Doctor does not verify permissions, outstanding needs or paired links.
Check them separately.

## How do I read the answer?

The [runner](application/command/run.ts) picks the output once, including for a
late cancellation. The [option reader](application/command/options.ts) stops
at the first `--`. Words after it belong to the other program. Answers to
questions go before that separator, including a confirmed `--yes`.

Only the runner sees [all command inputs](application/command/composed.ts).
Each command declares the subset it needs. [Opening the desktop](application/command/open.ts)
reads the last failed start. [Choosing a machine](application/command/use.ts)
reads the current terminal and its choices. Both use the [gateways](application/gateway/).
The [entry point](spwn.bin.ts) gives reach and sign-in the same login function.
It builds the command for the terminal. Without it, no session can start.
[File placement](application/command/placed.ts) receives just the library name
check and the image path calculation from the same entry point.
Keep I/O out of the [presenters](presentation/presenter/presenters.ts).
They return a view for pages of blocks, a named document or a generic document
drawn by key. The [messages](messages.yaml) supply common refusals and repairs.
Each call owns its failures. Keep terminal escapes in the terminal adapter.

[Text](infrastructure/outbound/terminal/terminal.ts) sends results to stdout
and refusals to stderr. A watch can print several results. Without a presenter,
the terminal can fall back to [JSON](infrastructure/outbound/data/json.ts).
Text can shorten step output or round sizes. `--json` writes the document
directly under `data`, with `citation` currently null and `machine` null when
unnamed. When the reader of stdout closes it early, as `spwn --help | head`
does, the command [ends quietly](infrastructure/outbound/terminal/streams.ts)
with exit 141. When only stderr is closed, it goes on to its own exit. Read the answer or `error` from stdout and check the
[exit status](../../docs/reference/commands.md#what-can-a-script-rely-on).
A [header adapter](infrastructure/outbound/terminal/header.ts) can announce
the chosen machine on stderr, in color when stderr is a terminal. Help, opening notices
and completion scripts are plain text.

A long call such as `spwn images build` or `spwn machinefile apply` says each step on stderr
as it begins, such as `14:02 fetch macos`. The answer stays alone on stdout, and
`--json` says no step.

For [guest sessions](application/command/reach.ts), `--json` can format a
Spwn refusal before launch. Once SSH starts, even noninteractive
`spwn machines exec` passes through SSH's stdout, stderr and exit status.
Expect no Spwn JSON wrapper around the command's output.

Text refusals normally show a sentence, a subject and a repair when available.
Use `error.code` in [JSON](infrastructure/outbound/data/json.ts) for matching.
[Presenters](presentation/ui/view.ts) select tones. The [terminal adapter](infrastructure/outbound/terminal/forms.ts)
chooses the escapes, for a stream that is a terminal alone: a pipe, a file and `--json` hold none.
Interactive operations can still require all three streams to be terminals.

### What does Control-C do?

It exits with 130. It stops an image build, an image update, a copy or a sign-in, and
[waits](application/command/halting.ts) to say what became of it. If Spwn itself
stops before it answers, the command says that the end is not known and how
to look. A second Control-C returns at once and says that the end was asked.
Any other act goes on: the command says so and names it as you typed it,
with secrets hidden.

A closed terminal window or a TERM signal stops the same acts. The
command then ends at once and says nothing: `spwn journal` tells the end.

## What does a command for several machines end with?

0 when nothing it was asked is left to do, 1 when a machine was not done. The
other machines are tried all the same and the whole answer is written, so a
script reads the status first and the answer second. The code is the same for
one machine and for all.

These are not failures, and end 0:

- a machine that keeps its own choice, or the one its Machinefile makes
- a machine or a linked Mac the command says it leaves out
- a stopped machine that has the choice once it starts, as an extension does

A setting does not reach a stopped machine when it starts. It waits there for
[`spwn settings refresh`](../../packages/core/machine/setting/README.md#which-choice-wins), so
that machine is not done and the command ends 1.

With `--json` the one object holds `data` whole and `error` beside it. Its code
is `call.some-not-done`, its `subject` the machines not done, its `repair` how
to ask them again. Why each was not done is beside it in `data`. The
[call](../../packages/core/kernel/call/undone.ts) says which machines these are, and only
the command line turns them into an error: the engine answers the document
alone, so the window and a linked Mac read it as before. Text shows the same
answer, says nothing more on stderr and ends 1.

`spwn settings set`, `spwn settings unset`, `spwn settings refresh`, `spwn extensions on`, `spwn extensions off` and
`spwn extensions unset` keep this rule for every machine. `spwn machines cleanup` keeps
it for the throwaways it leaves because it cannot prove Spwn made them.

## What does a refusal say when a command did part of its work?

A command that acts on several things, one after another, names in its refusal
what is done and what is not:

| Command                                                                                                | When one fails                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `spwn images update`, `spwn images build`, `spwn sources update` with no name, `spwn machines cleanup` | It tries the others, then fails once: what is done, what is not, and why for each. One of the first three interrupted halfway also names the ones not tried |
| `spwn quit --stop-machines`                                                                            | It stops there, since Spwn stays open: it names the machines already stopped and the ones not asked                                                         |
| `spwn plugins install`, `spwn plugins update` on one machine                                           | It stops there, since a later step can need the one that failed: it names the plugins not tried                                                             |

Such a refusal exits by its own type: 1 when something failed, 2 when each was
only refused.

## What should an example test?

Exercise help, the ordinary answer and refusal. Keep stdout, stderr and the exit
status distinct. [Consent](../../docs/guides/approve-a-change.md) can require a
bare flag, an exact name or a plan digest. Check a refusal leaves the target alone.
A plan flag belongs only to a call with a plan, as the [reference test](specs/command/reference/) checks.

Keep a story in a `*.spec.yaml` file under [stories](specs/stories/) or
the extension's own `specs/stories/`. Use the [one runner](specs/runner/stories/stories.test.ts)
and its disposable home. Add no code, `env` or `serve` override in a story.
[Global setup](specs/__setup__/stories.global-setup.ts) builds the programs
once per run. With `spwn-next-open` the [stand-in](specs/__setup__/stand-in.ts)
starts an engine for each command and waits for it to stop. Without that
marker it normally runs closed.

Cover commands, options, refusals, messages, exits and findings. Keep the
[pending list](specs/stories/pending.txt) shrinking. A command spec may retire a line
when a story would prove nothing more. Assert the actual answer.
A status alone, or only a closed-app refusal, leaves a gap in
[command coverage](../../specs/__setup__/told.ts). Check the
[forms](specs/command/forms/forms.test.ts) against the document, including
the fields the text deliberately shortens. Keep business decisions out of the view.

Show each act done by at least one story, with what goes and what stays. An act
that needs a Mac, a person or a whole machine names the spec that does it, and
why, in the [other places](specs/stories/elsewhere.txt). The
[same test](specs/command/reference/proved.test.ts) refuses an act with neither.
