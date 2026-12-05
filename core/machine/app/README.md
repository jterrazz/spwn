# app

The software installed on a machine, by the method its store entry names.

## Contract

- Owns: what is installed on a machine, the choice of the method that installs each app, and the kinds `app` and `manager` of the store.
- Imports: `core/kernel`, `core/extension`, and `machinefile`, `machine` and `setting` through their contracts.
- Imported by: `provisioning`, which applies the key `apps`, and `engine`, which composes it.
- For an extension: a way to install an app, one per manager; no concept of the API holds it yet, and every extension that waits for it says so in its manifest.
