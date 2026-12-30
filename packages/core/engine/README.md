# packages/core/engine

The engine: what runs under the machine bricks, holds the parts of the program, and names no machine brick and no extension.

| To trace                              | Read                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Assembly, switches and scheduled work | [Engine](engine/README.md) and [rules](rules/README.md)                                                     |
| The operations a part may ask for     | [Host](host/host.ts) and [system](system/README.md)                                                         |
| The machine list, pages and problems  | [Navigation](navigation/README.md), [findings](findings/README.md) and [permissions](permissions/README.md) |
| State and credentials                 | [Memory](memory/README.md) and [vault](vault/README.md)                                                     |
| SSH reachability and device trust     | [Device](device/README.md) and [link between engines](link/README.md)                                       |

## Owns

- Services every part of the program shares. The [core](../core.ts) supplies the machine
  operations the engine needs.
- The [host contract](host/host.ts) through which parts contribute to the program.
  Command declarations import shared [failure modes](host/modes.ts) directly.
  The full host also assembles system services that a declaration must never load.

## Never

- Chooses the extensions that ship or imports a machine brick. See [the zone](zone.yaml).
- Assumes a declaration gives access to every service. The engine supplies a scoped handle.
- Delegates durable credentials, pairing records or database migration to an
  extension. Its histories can be erased on a normal reset.

## Where is the boundary enforced?

- A call is local unless marked otherwise. [Link checks](link/README.md)
  can refuse even a marked call before its handler runs.
- [Clearing a finding](findings/README.md) is local. A reporting device
  cannot dismiss it from afar. Clearing is separate from repair.
- A [vault grant](vault/README.md) names an entry and a machine. It contains
  no value.
- A bridged start needs [lockdown evidence](../machine/hypervisor/README.md)
  for that guest. An image description cannot supply it.
- Pass file and process requests through the system adapter, link traffic
  through the link adapter and database writes through memory. Check the
  [boundary rule](../../../specs/architecture/__setup__/rules/doors.ts)
  for exceptions allowed to specific adapters.
