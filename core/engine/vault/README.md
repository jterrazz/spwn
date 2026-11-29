# vault

The secrets this Mac keeps, and the grant of a name to a machine, never of a value.

## Contract

- Owns: the custody of every secret of this Mac, in the keychain of its system; the grant that lets a machine use a secret by its name; the delivery of one, to a guest of this Mac alone.
- Imports: `core/kernel`, for `secret`, and `device` through its contract.
- Imported by: `engine`, which hands a part the names it was granted.
- For an extension: a name it may ask for; never a value, and never a place of its own to keep one.

An extension keeps nothing only the owner can redo. A secret, a pairing and a grant are kept here and in `device`; what an extension keeps is a history the engine can empty and fill again. A rule holds it: an extension holds no vault and no chain of steps of its own.

A secret is in no stream and no dump of the memory.
