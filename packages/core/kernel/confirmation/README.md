# confirmation

The question asked before a loss, and the word that answers it.

## Owns

- [Actions and answers](confirmation.ts) distinguish a plain yes, a typed name,
  a matching name and withheld consent.
- [Context](context.ts) carries the answer for a run alongside cancellation and other
  values scoped to that run. Only the journaled call can supply a resolved
  target. Conflicting names leave the target absent. Recording grants no permission.
- [Work of the engine's own](doing.ts) says the acts it does as it begins and ends,
  so what was read before them is read again.

## Never

- Asks a person directly. The face collects the answer.
- Turns an unverified name from another process into permission to erase.

The [tests](__tests__/confirmation.test.ts) distinguish an absent answer from a
withheld one. See [call binding](../call/call.ts) for where the answer is required.
