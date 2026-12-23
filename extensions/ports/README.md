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

| Pair of calls             | Meaning                                         |
| ------------------------- | ----------------------------------------------- |
| `share` and `unshare`     | Manage the link Spwn records for a port.        |
| `declare` and `undeclare` | Record or forget a route provided outside Spwn. |

The default is a **private share** via Tailscale Serve. A public share uses
Funnel over HTTPS and requires `--confirm public`. Turning HTTPS off affects
private shares, which can then use plain HTTP.

Sharing beyond the machine needs signed-in Tailscale with permission to serve.
On Linux the user may need operator access. A listener address alone does not
establish who can reach it.

## When does a Mac share for its guest?

| `tailscale status` on the guest                                      | Who serves the share                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------- |
| It is signed in                                                      | The guest                                                 |
| There is no Tailscale, or it says `Logged out.`                      | [Its Mac](internal/application/networks.ts), if signed in |
| Anything else, such as stopped, waiting for approval or out of reach | Nobody. The share is refused and the Mac is asked nothing |

The Mac serves the guest's port from its own Tailscale, at its own link, and
only for a guest reachable behind it. The answer, the list and the page then say
`through This Mac`. A share with no such name is served by the machine itself.
A public share says it when it asks for `--confirm public`, before anything
changes. A private share asks nothing, so its answer is the first to say it.
With `--confirm public` given at once, only the answer says it.

The question carries a mark of the port, the machine that serves it and who
reaches it. If one changed when you answer, nothing opens and you are asked again.

Unsharing takes back the entry recorded for that guest from the Mac, even when
the guest is stopped. The Mac's own beat takes back the entries of a deleted one.

## Which ports can I share?

`--to local` can withdraw the previous managed share and record a localhost
URL. It leaves service bindings and independent routes alone. Check both
separately. A public Funnel set up outside Spwn can still serve the port.

Private sharing needs no typed confirmation.
[Shareable ports](internal/domain/ports.ts) start at 1024, which excludes SSH
on 22. A direct private share needs its own free serving port. A public share
takes the first free Funnel port among 443, 8443 and 10000. A private share
carried by a Mac for a guest uses a free port in 40000–40999 and can be refused
once the guest has 20 entries through the Mac. Even a stale entry can occupy
a port. Spwn [matches](internal/domain/tailnet.ts) the serving port, audience,
scheme and target before withdrawing its entry.

## What can a list miss?

The [listener scan](internal/domain/listeners.ts) runs as the machine's user.
On macOS, `lsof` can miss other accounts' sockets. `--all` includes loopback
listeners. Even with `--all`, the scan omits every shared or declared port
from the listener rows. The list shows those records separately and
does not verify that a declared service works. Reach is inferred from addresses,
with a separate limit for a guest behind its Mac.

On macOS, `program` lists the distinct command names that `lsof`
reports for a port. ControlCenter on 5000 or 7000 carries the AirPlay
label. A port with no reported command has no `program` field.

The extension runs commands through the machine with a [30-second bound](internal/infrastructure/clock/clock.ts).
It cannot grant itself admin rights or read home files. Real listener output
and signed-in Serve and Funnel cases, including HTTP, remain
[pending](../../packages/test/systems/pending.txt).

## What does `--plan` read?

`share`, `unshare` and `https` answer their [plan](internal/application/plans.ts)
with `--plan`: who would reach the port, on which port of which machine, and
which link stops working. A plan asks for no word. It runs only commands that
read, such as `tailscale status`, and opens, closes and records nothing. It is
[refused](specs/ports/plans/) where the change would be. The full link is known
only once Tailscale serves it. What the plan read can change before you run the
command, and the command reads it again.

## What if a change fails?

**The port may still be live.** If `spwn ports unshare` saves a
[pending removal](specs/ports/drop/), later beats retry it while the job runs
and that record remains. A failed audience change, even to `local`, or a
failed HTTPS change can leave the old entry in place without saving a retry.
Check the serving network and retry the requested change explicitly.

Resolve outstanding shares **before** disabling this extension. A
[normal reset](../../core/engine/memory/README.md#what-does-reset-erase) keeps
`ports.ports`, including pending withdrawals. A [fresh start](../../core/engine/memory/README.md#before-a-fresh-start)
is refused while a share is served or waits to be withdrawn. Spwn keeps only the last table for each machine.
When a beat can verify an entry has gone, it forgets the share without
automatically serving it again. Removing a declaration never withdraws the
external service. Declarations live in the table alone, outside the Machinefile.

## Which part of a URL is private?

Keep secrets out of declared URLs. Use HTTP or HTTPS with a host and no user.
An invalid URL is [refused](internal/domain/url.ts) and an old invalid value is
omitted from the ordinary answer. The [reply](internal/application/table.ts)
shows the path and omits the query and fragment. The [history](internal/application/ports.ts)
keeps the complete URL in `ports.ports`. A memory dump can contain it.

Compare the [sharing](specs/ports/share/) and
[listing](specs/ports/list/) specs before changing how an audience is shown.
