# core/engine

The engine: what runs under the three spaces, holds the parts of the program, and names no brick of a space and no extension.

| To trace                              | Read                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Assembly, switches and scheduled work | [Engine](engine/README.md) and [rules](rules/README.md)                                                     |
| The operations a part may ask for     | [Host](host/host.ts) and [system](system/README.md)                                                         |
| The machine list, pages and problems  | [Navigation](navigation/README.md), [findings](findings/README.md) and [permissions](permissions/README.md) |
| State and credentials                 | [Memory](memory/README.md) and [vault](vault/README.md)                                                     |
| A paired Mac                          | [Device](device/README.md) and [link between engines](link/README.md)                                       |

## Owns

- Services shared by product spaces. The [core](../core.ts) supplies the machine
  operations the engine needs.
- The [host contract](host/host.ts) through which parts contribute to the program.

## Never

- Chooses the extensions that ship or imports a machine brick. See [the zone](zone.yaml).
- Assumes a declaration gives access to every service. The engine supplies a scoped handle.
