# packages/core/machine

The Machine core: a machine and what it is made of, standing on the engine.

| To trace                        | Read                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| First run on this Mac           | [Setup](setup/README.md)                                                                      |
| A guest, its disk or its source | [Machine](machine/README.md), [hypervisor](hypervisor/README.md) and [image](image/README.md) |
| What should be installed        | [Machinefile](machinefile/README.md) and [plugin](plugin/README.md)                           |
| A value and who controls it     | [Setting](setting/README.md)                                                                  |
| What the machine needs          | [Overview](overview/README.md) and [checks](checks/README.md)                                 |

## Owns

- Machine names, state, life cycle and the operations supplied to the engine.
- The relationship between a followed file, the plan it describes and the
  records of what has been applied.

## Never

- Chooses which extensions ship. See [core composition](../core.ts).
- Treats a guest name alone as proof that an unattended deletion is safe.
  Read [the upkeep rules](../engine/rules/README.md) before changing cleanup.

## Where does a new feature go?

Keep optional features in [extensions](../../extensions/README.md).
Use the extension API and leave the program's list to the app. In a
core proof use the specimen. Avoid naming a shipped extension here.
Agent behavior is outside the [Machine space](zone.yaml). The
[engine](../engine/README.md) holds the parts, configuration,
permissions and memory. [Core composition](../core.ts) connects
this space to it.
