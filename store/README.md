# store

The shelf of everything installable by name, as data and never beside code.

An entry is a folder, `store/<kind>/<name>/`, and its `entry.yaml`. A brick that publishes a slot reads the entries of the kind it names; adding one changes no code.

## Owns

- The entries, by kind: what each one is called and what it declares.
- The list of kinds, in `zone.yaml`.

## Never

- Code: what an entry needs done is done by the brick that reads its kind.
- The way an entry is found, validated or applied: it goes to the brick that publishes the slot.
- A value that belongs to one machine or one project: it is kept by the brick that owns that noun.
