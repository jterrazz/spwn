# spwn

The one program, as the list of bricks it links and the specimen binary that runs them.

`composition/` is that list: a brick absent from it is not linked. `spwn-next/` is the specimen binary, named so while today's `spwn` (`apps/cli`) and `station` (`machines/`) still run; its commands, their help and their errors are all derived from the calls of the listed bricks, and none is written by hand.

```sh
make skeleton-build
.artifacts/go/spwn-next
```
