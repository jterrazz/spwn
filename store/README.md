# store

The shelf of everything installable by name, as data and never beside code.

An entry is a folder, `store/<kind>/<name>/`, and its `entry.yaml`. The unit that owns a kind reads its entries; adding one changes no code. An extension that owns a kind ships its own entries in its folder, so they go when it goes; an entry of the same name here wins.

## Owns

- The entries, by kind: what each one is called and what it declares.
- The list of kinds, in `zone.yaml`.

## Never

- Code: what an entry needs done is done by the unit that owns its kind.
- The way an entry is found, validated or applied: it goes to the unit that owns its kind.
- A value that belongs to one machine or one project: it is kept by the brick that owns that noun.
