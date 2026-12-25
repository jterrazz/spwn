# hardware

The machine at work as its kernel reports it, and where its power comes from.

It starts as `{"hardware":{"data":{"size":0,"used":0},"kernel":"","load":[0,0,0],"memory":{"available":0,"total":0},"processors":0,"received":0,"root":{"size":0,"used":0},"written":0},"power":{"battery":false,"onBattery":false,"percent":0}}`.

No program declares it.

Cases that start from it: `programs/df/cases/data-seeded-on-darwin.spec.yaml`, `programs/df/cases/root-seeded-on-darwin.spec.yaml`, `programs/sysctl/cases/hardware-seeded-on-darwin.spec.yaml`.
