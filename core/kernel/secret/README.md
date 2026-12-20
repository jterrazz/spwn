# secret

A value that is never printed, formatted or sent in clear, and opens through one door.

In this build, held values have safe display forms. Once revealed, their bytes
need separate protection. Screening cannot recognize all private text.

## Owns

- A [held value](value.ts) that prints its name or a marker. Code that needs the value
  has to ask for it explicitly.
- [Screening](screen.ts) for the [shapes](shapes.ts) and [issued values](issued.ts)
  that should stay out of output.

## Never

- Persists a value or grants a machine access. Those decisions belong to the
  [vault](../../engine/vault/README.md).
- Treats an incoming placeholder as the original secret.

Use synthetic values in the [value](__tests__/value.test.ts) and
[screening](__tests__/screen.test.ts) tests. Check the displayed and serialized forms.
