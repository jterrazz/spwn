# link

Two engines talking: the door, the hello, the verdict per channel, and the mirror of a far Mac.

## Contract

- Owns: the door another engine knocks at; the hello, where each side says who it is and the mark of each of its channels; the verdict per channel, on or off; the mirror, what this Mac shows of a far one; the address of a machine, a device and a name.
- Imports: `core/kernel`, for `call` and `channel`, and `device` through its contract.
- Imported by: `engine`, which sends a far call through it.
- For an extension: nothing; its calls are a family like any other, and a far Mac reaches none of its acts.

A call is local unless its declaration says otherwise. A far Mac reaches only a call marked for it, and every other is refused before its handler runs.

A far Mac writes only its own: the mirror is bound to the device at the hello, and no mirror of this Mac can be built.

The network is opened here and nowhere else: `net` is imported under this brick alone, and by the face that listens.
