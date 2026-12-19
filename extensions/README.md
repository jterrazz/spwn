# extensions

Every feature of the program that is not the core, each one a folder that gives the core one value through the API.

| To work on                           | Read                                 |
| ------------------------------------ | ------------------------------------ |
| A tool's sign-in                     | [Accounts](accounts/README.md)       |
| Resource use over time               | [Activity](activity/README.md)       |
| Background jobs on a Mac             | [Automations](automations/README.md) |
| Keeping a Mac awake                  | [Awake](awake/README.md)             |
| Listening ports and shares           | [Ports](ports/README.md)             |
| Server status and health             | [Servers](servers/README.md)         |
| Disk usage and cleanup               | [Storage](storage/README.md)         |
| A minimal declaration used in proofs | [Example](example/README.md)         |

## Owns

- One folder per capability. Each returns a value through the
  [extension API](../core/extension/README.md).
- Each capability's calls, presentation and tests, including any Machinefile keys it contributes.

## Never

- Imports an engine implementation to reach a machine.
- Decides which capabilities ship. The [program's list](../app/engine/extensions.ts) does.

## How do I add a contribution?

Read [the example](example/extension.ts) and find an existing use in
[API coverage](../docs/reference/api-coverage.md). Declare what the part needs,
supply a focused spec and check [the shared contract](../core/engine/specs/extensiontest/).
Regenerate the surface as described in [Develop](../docs/guides/develop.md).
