# step

One thing to do on a machine, shown before it is run, with the files it may change or the reason it cannot say them.

## Owns

- [Step](step.ts) holds the explanation, command words, admin claim and expected writes.
- `writes` names the paths a command declares it may change. An empty list
  declares no writes. The declaration itself cannot enforce that limit.
  `writesUnknown` supplies a reason when the paths cannot be predicted.

## Never

- Executes a command or grants administrator rights.
- Hides uncertainty behind an empty list of writes.

The [step tests](__tests__/step.test.ts) check what can be shown as a step.
[Machinefile](../../machine/machinefile/README.md) groups steps into a plan.
