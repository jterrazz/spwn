# packages/extensions

Every feature of the program that is not the core, each one a folder that gives the core one value through the API.

| To work on                           | Read                                          |
| ------------------------------------ | --------------------------------------------- |
| A tool's sign-in                     | [Accounts](machines/accounts/README.md)       |
| Resource use over time               | [Activity](machines/activity/README.md)       |
| Background jobs on a Mac             | [Automations](machines/automations/README.md) |
| Keeping a Mac awake                  | [Awake](machines/awake/README.md)             |
| Listening ports and shares           | [Ports](machines/ports/README.md)             |
| Server status and health             | [Servers](machines/servers/README.md)         |
| Disk usage and cleanup               | [Storage](machines/storage/README.md)         |
| A minimal declaration used in proofs | [Example](machines/example/README.md)         |

## Owns

- One folder per capability, in the domain of the space it declares. Each returns a value through the
  [extension API](../core/extension/README.md).
- Each capability's calls, presentation and tests, including any Machinefile keys it contributes.

## Never

- Imports an engine implementation to reach a machine.
- Decides which capabilities ship. The [program's list](../../apps/engine/extensions.ts) does.

## Which boundary applies?

An extension adds a capability to the program. An app, setting or skill a
machine can have belongs to a [plugin](../core/plugin/README.md). Keep
extensions independent. Share an API concept through the core when two
extensions need it. An extension cannot use the name of a built-in plugin
or of a command it provides. The [store rules](../../specs/architecture/__setup__/rules/store.ts)
check these names. An extension may ship entries of kinds it declares.
It cannot import another extension to read that extension's private data.

Use the machine handle and the declared configuration for operations. The
engine supplies job times and keeps histories. Host files and clocks needed
by adapters belong behind their declared boundaries. Declare a command
beside its call. A name in help does not ensure the target can run it.
[The example](machines/example/README.md) is for tests alone.

## How do I add a contribution?

Read [the example](machines/example/extension.ts) and find an existing use in
[API coverage](../../docs/reference/api-coverage.md). Declare what the part needs,
supply a focused spec and check [the shared contract](../core/engine/__tests__/extensiontest/).
Keep `extension.yaml` byte for byte equal to the [manifest](../../specs/extensions/manifest/manifest.test.ts)
derived from the value. The check includes the example. `make generate`
refreshes the [reference](../../docs/guides/develop.md) and other generated
files. It does not rewrite these manifests.
