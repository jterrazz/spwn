# call

A call declared once, with its name, its summary, its example, its inputs and the ways it fails.

## Owns

- [Declarations](declaration.ts), [inputs](inputs.ts) and the [metadata](meta.ts) a face reads.
- [What a machine may ask](opened.ts). Each declaration says the scope a machine needs, or `never`.
- [Binding and dispatch](call.ts). A router lists handlers. A caller uses `ask` with
  the declaration that describes the expected answer.

## Never

- Gives consent on behalf of the caller.
- Treats an undeclared error as an ordinary declared failure.

## Where does confirmation happen?

A confirming call may restrict a plain yes to selected values of one required argument
with `yesFor`. [Help](../command/usage.ts) and the [generated skill](../generator/skill.ts)
list the choices. Give at least one nonblank choice. The [declaration](meta.ts)
cannot combine this condition with a name, typed word, conditional flag or
erasing switch. The [binding](call.ts) checks the decoded value before running
the handler. A nonstring still triggers the question. A preview needs no consent.

For an extension, the positional argument determines consent even if
the target machine has the same name as a choice. Only a choice covered
by `yesFor` can trigger a completion notice. With `lasts: 'operation'`,
ordinary choices register immediately and covered choices register
once the caller gives consent.

See the [binding tests](__tests__/meta.test.ts) and the
[hosted extension tests](../../../../apps/engine/__tests__/guarded.test.ts).

## What if a handler throws?

Declare the failures the handler can report, including I/O errors, and wrap the
original error as the cause. An undeclared failure becomes `call.undeclared-failure`,
except `failure.silent`, which any call that asks a machine can meet.
The [command boundary](../command/wire.ts) reports a [panic](panic.ts) as
`command.call-broke` with only the call name. The thrown text can echo
private input. Never pass it through.

A thrown value outside `Error` counts as a panic. So do assertion failures,
Node errors with `ERR_` codes and JavaScript errors such as `TypeError`,
`RangeError`, `ReferenceError`, `SyntaxError`, `EvalError` and `URIError`.
For errors, check for a failure in the cause chain or a platform error
first. Either takes precedence. A `DOMException` or a nonempty string
code outside `ERR_`, such as `ENOENT` or `ConnectionRefused`, still needs
a declared failure.
