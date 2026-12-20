# step

One thing to do on a machine, shown before it is run, with the files it may change or the reason it cannot say them.

## Owns

- [Step](step.ts) holds the explanation, command words, admin claim and expected writes.
- `writes` names the paths a command declares it may change. A leading
  `/` makes a path absolute. Other paths start at the home of the user
  running the command. An empty list
  declares no writes. The declaration itself cannot enforce that limit.
  `writesUnknown` supplies a reason when the paths cannot be predicted.
  Review that reason before approving a [plugin plan](../../machine/plugin/README.md).

## Never

- Executes a command or grants administrator rights.
- Hides uncertainty behind an empty list of writes.

Use the constructors on the API you import. The
[extension API](../../extension/vocabulary.ts) offers both. The
[plugin API](../../plugin/plugin.ts) exposes `writes` only for effects.
An effect step with unknown writes is refused.

The constructor is private. `sound()` requires an explanation, a
nonempty command list and either a file list or a nonempty reason.
`asRoot()` returns a step that claims root. The [engine](../../engine/system/README.md)
still has to check and run the plan.

The [step tests](__tests__/step.test.ts) check what can be shown as a step.
[Machinefile](../../machine/machinefile/README.md) groups steps into a plan.
