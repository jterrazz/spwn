# call

A call declared once, with its name, its summary, its example, its inputs and the ways it fails.

## Owns

- [Declarations](declaration.ts), [inputs](inputs.ts) and the [metadata](meta.ts) a face reads.
- [Binding and dispatch](call.ts). A router lists handlers. A caller uses `ask` with
  the declaration that describes the expected answer.

## Never

- Gives consent on behalf of the caller.
- Treats an undeclared error as an ordinary declared failure.

## Where does confirmation happen?

A confirming call may restrict a plain yes to selected values of one required argument
with `yesFor`. The handler checks the decoded input. A name or an erasing switch needs
its own form of confirmation. A plan can be read before consent.

The [binding tests](__tests__/call.test.ts) exercise those choices.

## What if a handler throws?

Declare the failures the handler can report, including I/O errors, and wrap the
original error as the cause. An undeclared failure becomes `call.undeclared-failure`.
[A panic](panic.ts) such as an unwrapped programming error or a thrown string
passes to the [command boundary](../command/modes.ts) as `command.call-broke`.
A system error such as `ENOENT` still needs a declared failure.
