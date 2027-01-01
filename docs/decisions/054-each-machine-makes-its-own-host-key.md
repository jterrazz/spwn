# ADR-054: Each machine makes its own host key

**Status:** Proposed
**Date:** 2027-01-01

## Context

A machine is a copy of an image, and the copy holds the ssh host key of that
image. The pin of a machine should name that machine alone.

The choices were to take the keys out of the images, to write a key from the
Mac, or to have each guest make its own. The first needs every image built and
fetched again. The second lets a private key leave the Mac that made it.

## Decision

- The first start of a new machine has the guest make every host key again, as root, through the hypervisor. Only then is the public key read, by that same way, and pinned.
- Its record says that a key is owed, from the creation until the pin. The pin and the end of that debt are one write.
- The new keys are whole and on the guest's disk before the former go. A failed or cut start pins nothing, and the next one makes them again.
- A key that cannot be made stops the machine. No login is tried under the key of the image.
- A machine made before this record owes nothing. No start and no update changes its key.
- Only Spwn on a Mac runs machines of its own. On any other host, a start makes no key and pins the one it reads.
- A host certificate a person put in an image of theirs is left in place. It was signed for the key of that image, so they sign the new one.

## Consequences

- The first start takes about half a second more for Ubuntu and two seconds for macOS.
- An older machine gets its own key only by being made again.
- Images stay as they are.
