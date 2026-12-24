# secret

A value that is never printed, formatted or sent in clear, and opens through one door.

In this build, held values have safe display forms. Once revealed, their bytes
need separate protection. Screening cannot recognize all private text.

## Owns

- A [held value](value.ts) that prints its name or a marker. Code that needs the value
  has to ask for it explicitly.
- The [mark](mark.ts) of a private input: how a plan's digest binds it. It is keyed by what the engine drew at random,
  so it ends with the engine and helps nobody guess the input.
- [Screening](screen.ts) for the [shapes](shapes.ts) and [issued values](issued.ts)
  that should stay out of output, and for a value [said beside its name](given.ts).
- [What is shown of an address](address.ts): its scheme, host and path. Its user part, its
  query and its fragment read `withheld`, whatever they hold. In what a tool says of it, only
  [what asks a build](asking.ts) stays: the value of a name such as `platform` or `version`.
- [What a failed command said](said.ts): the end of its answer, bounded and screened, beside its exit. What reads
  as a secret is withheld there, a token [broken over lines](broken.ts) included.
- [What another device reads](hidden.ts) in place of a secret's name and of the machine
  approved for it.

## Never

- Persists a value or grants a machine access. Those decisions belong to the
  [vault](../../engine/vault/README.md).
- Treats an incoming placeholder as the original secret.

## What can still be visible?

Keep held values out of logs, errors and formatted text. A value's
display and JSON forms expose its name or `withheld`. Treat the name
as visible. `reveal()` returns a copy of the bytes if present. Protect
that copy. Reading JSON or text through the value's unmarshal methods
clears both the name and the bytes. Supply a value locally through a
[vault adapter](../../engine/vault/README.md#where-can-a-value-go).
Never send it in a document. The extension API's `secret` input kind
does not give a handler custody of a vault value.

The screen replaces recognized private keys, authorization headers,
URL credentials, selected query values, issuer-specific tokens and
some long mixed strings. It also hides the [value given to a name](assigned.ts)
such as `PASSWORD=`, `API_KEY=`, `Cookie:` or `X-Api-Key:` and keeps the name. The same goes for `--password VALUE`,
`password: VALUE`, a quoted value in JSON, `curl -u user:VALUE`, `sshpass -p`, `PASS=` and `KEY=`.
In a sentence, a plain word of small letters after a colon stays. It deliberately leaves many paths, identifiers,
digest strings and public key bodies visible. Short or unfamiliar secrets
can pass through: the end of what a failed step answered shows a secret of no
known shape whole, in the text, in `--json` and in the logs. Lowercase hex of 40 or 64 characters
stays readable in a step's answer, because it looks like a checksum. Do not rely on screening to make private text safe.

Use synthetic values in the [value](__tests__/value.test.ts) and
[screening](__tests__/screen.test.ts) tests. Check the displayed and serialized forms.
