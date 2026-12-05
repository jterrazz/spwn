# provisioning

Plans and applies a Machinefile to a machine, and says where the machine has drifted from it.

## Contract

- Owns: the one loop of plan, approved apply and drift, over every key of a Machinefile in its order.
- Imports: `core/kernel`, `core/extension`, and `machinefile`, `machine`, `setting` and `app` through their contracts.
- Imported by: `engine`, which composes it.
- For an extension: it runs the plan of every `Key` an extension gives; an extension never applies by itself.
