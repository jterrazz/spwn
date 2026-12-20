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

The default is a **private share** via Tailscale Serve. A public share uses
Funnel over HTTPS and requires `--confirm public`. Turning HTTPS off affects
private shares, which can then use plain HTTP.

Sharing beyond the machine needs signed-in Tailscale with permission to serve.
On Linux the user may need operator access. A guest can use its own connection
or [its Mac's](internal/application/networks.ts) when the guest is reachable
behind that Mac. A listener address alone does not establish who can reach it.

**A failed withdrawal can leave the port live.** If the network does not take
the entry back, Spwn keeps track of the [pending removal](specs/ports/drop/)
and tries again on later beats. Check the serving network before assuming
access ended. Removing an external declaration does not withdraw the external
service. A declared URL is shown without its query and fragment, but its path
is visible.

Compare the [sharing](specs/ports/share/) and
[listing](specs/ports/list/) specs before changing how an audience is shown.
