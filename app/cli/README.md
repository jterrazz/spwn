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

## What works with the app closed?

Help and version can be read locally. `spwn open` starts the desktop.
[Closed commands](specs/command/closed/) exercise the paths that can answer without a
running engine. [Opening](specs/command/open/) has its own proof.

## What should an example test?

Exercise help, the ordinary answer and refusal. Keep stdout, stderr and the exit
status distinct. [Consent](../../docs/guides/approve-a-change.md) can require a
bare flag, an exact name or a plan digest. Check a refusal leaves the target alone.
A plan flag belongs only to a call with a plan, as the [reference test](specs/command/reference/) checks.
