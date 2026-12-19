# permissions

The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.

## Owns

- The [permission catalogue](contract/permissions.ts) and
  [the last report from the desktop](internal/application/permissions.ts).
- The request to open the corresponding pane of System Settings.

## Never

- Asks macOS for consent while listing permissions.
- Grants a permission or treats opening a pane as success.

## Why does the list say a permission could not be read?

The desktop sends a complete report. A missing entry, an unknown state or
a failed read leaves the engine without a reliable answer for that row.
The next report replaces the previous one. [Findings](../findings/README.md)
decides which results need the owner's attention.

Compare the [report](specs/permissions/tell/), [list](specs/permissions/list/)
and [request](specs/permissions/ask/) specs.
