# volumes

The devices the disks are on and what each volume has left, in bytes, 0 for the size less what is used: the root, and the data volume of a Mac, which share one container.

It starts as `{"data":{"device":"/dev/disk3s5","free":0},"root":{"device":"/dev/root","free":0}}`.

No program declares it.

Cases that start from it: `programs/df/emulated/data-seeded-on-darwin.spec.yaml`, `programs/df/emulated/root-seeded-on-darwin.spec.yaml`.
