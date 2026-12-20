# cli

The command line of the program: one binary, every command derived from a call.

| Question                               | Start with                                                                                                                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| What words can I type?                 | [Commands](../../docs/reference/commands.md) and [the name table](commands.yaml)                                           |
| Why does a name reach this call?       | [Command construction](infrastructure/outbound/terminal/commands.ts) and [the parser](../../core/kernel/command/README.md) |
| Which target receives the request?     | [Placement](application/command/placed.ts) and [reach](application/command/reach.ts)                                       |
| How does an answer look?               | [Presenters](presentation/presenter/) and [terminal output](infrastructure/outbound/terminal/terminal.ts)                  |
| How can I prove the exact interaction? | [CLI stories](specs/stories/) and [the test guide](../../docs/guides/test.md)                                              |

## Owns

- [The executable](spwn.bin.ts), its terminal bindings and how it presents the
  program's declared calls.
- Local work such as [launching the desktop](infrastructure/outbound/desktop/desktop.ts),
  shell completions and the [terminal's choice of machine](application/command/use.ts).

## Never

- Starts an engine for an ordinary request just because the desktop is closed.
- Changes a call's consent requirement or declares its own meaning for a flag.

## How does a command get its name?

The [program's declarations](../engine/declared.ts) supply the available calls.
The name table groups commands, gives exceptions and identifies calls hidden from help.
A group can give a short form. For instance, `spwn machines` and `spwn machines list`
name the same read. A name in the table alone does not install a handler.

Use `spwn machines list --help` for details. `spwn machines --help` describes
the group. [Detailed help](../../core/kernel/command/usage.ts) lists the
command's own errors when declared. It leaves out shared `--on` errors.

## Which machine will change?

Run `spwn use` to see this terminal's choice. `spwn use dev` remembers a name.
It is checked when used. `spwn use -` returns to the previous choice and
`spwn use "This Mac"` selects the local machine.

For a command that accepts `--on`, an explicit target wins. A saved choice
can supply it otherwise. A missing chosen machine or unreadable choice can
stop the call. A stale selection does not redirect work to This Mac.
`--all-machines` and `settings set` or `settings unset` with `--all` bypass
the saved choice. Outside a recognized terminal, `use` reports This Mac and
refuses to set a choice. Name the target explicitly in scripts.

## What works with the app closed?

- Help, `--version` and [completion](application/command/local.ts) need no running
  app. So do `use` and `preferences edit`, subject to their terminal requirements.
  [Opening](specs/command/open/) asks the desktop to start. Check `spwn status`
  for readiness.
- [Status, doctor, logs and uninstall](../engine/alone.ts) have handlers that can
  answer without the engine. A status read can report `open: false` successfully.
  Uninstall requires the engine to be closed and still checks confirmation.
- When no engine is listening, ordinary calls such as `spwn machines list`
  report the closed app and exit 3. A name in [commands.yaml](commands.yaml) alone is insufficient.
  See [closed command cases](specs/command/closed/).

## How do I read the answer?

[Text](infrastructure/outbound/terminal/terminal.ts) sends results to stdout
and refusals to stderr. A watch can print several results. Without a presenter,
the terminal can fall back to [JSON](infrastructure/outbound/data/json.ts).
With `--json`, read the answer or `error` from stdout and check the
[exit status](../../docs/reference/commands.md#what-can-a-script-rely-on).
A working-machine notice can still appear on stderr. Help, opening notices
and completion scripts are plain text. [Guest sessions](application/command/reach.ts)
can return SSH's own exit status.

## What should an example test?

Exercise help, the ordinary answer and refusal. Keep stdout, stderr and the exit
status distinct. [Consent](../../docs/guides/approve-a-change.md) can require a
bare flag, an exact name or a plan digest. Check a refusal leaves the target alone.
A plan flag belongs only to a call with a plan, as the [reference test](specs/command/reference/) checks.
