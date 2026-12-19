# ports

See what listens on a machine, and share a port beyond it.

## Owns

- [Calls](contract/ports.ts) that list listeners, share or unshare a port,
  record external exposure and manage HTTPS.
- The [declarations](internal/application/declaration.ts) and
  [listener parsing](internal/domain/listeners.ts) behind the page.

## Never

- Starts an external share just because a person declared one.
- Treats an omitted audience as permission to make a port public.

## What is the difference between a share and a declaration?

| Pair of calls             | Meaning                                            |
| ------------------------- | -------------------------------------------------- |
| `share` and `unshare`     | Ask the configured service to change reachability. |
| `declare` and `undeclare` | Record or forget a route provided outside Spwn.    |

The default audience for a share is private. A public share requires the word
`public` as confirmation. Compare the [sharing](specs/ports/share/) and
[listing](specs/ports/list/) specs before changing how an audience is shown.
