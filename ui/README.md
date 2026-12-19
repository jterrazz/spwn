# ui

What every surface is drawn with, which knows no space.

## Owns

- The theme: colours, type, spacing.
- The generic components: what a display is assembled from, with no product noun in their names.

## Never

- A component that names a product noun (a thread of the board, a row of machines): it is a `display/`, in the brick that owns the noun.
- A request for data: a display is given its document, and a host does the asking.
- A rule: it goes to the `internal/domain` of the brick that owns it.
