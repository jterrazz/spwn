# command

The command of a program, derived from the declaration of a call.

## Owns

- [Program](command.ts) maps a call to the names a person can type.
- [Word parsing](words.ts) separates flags from arguments and carries the values in order.
- [Usage](usage.ts) describes those inputs. The [reference](../../../../docs/reference/commands.md)
  uses the same declarations.

## Never

- Treats a flag value as consent. Only a bare `--yes` in option position counts.
- Interprets an argument after `--` as an option.

In option position, `--yes=` and `--yes=value` both refuse the whole
command, even beside a bare `--yes`. A word consumed as the value of
another flag stays data, including `--yes`.

[Word tests](__tests__/words.test.ts) cover empty and valued forms, including a bad
form next to a bare flag. The [call](../call/README.md) decides which answer it needs.
