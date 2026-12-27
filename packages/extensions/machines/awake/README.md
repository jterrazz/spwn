# awake

Keep a Mac from sleeping when idle for a set time, and say when it is kept.

In this build, a hold applies to the Mac. Guests follow it. A lid hold needs separate approval to start and release, and release can fail.

## Owns

- The [keep, show and off calls](contract/awake.ts) and the
  [hold](internal/application/awake.ts) for a Mac.
- The [term](internal/domain/awake.ts), the power reading and the
  [additional request for the lid](internal/application/lid.ts).

## Never

- Treats a request for a timed hold as permission to change every power setting.
- Assumes that every Mac has a battery.

## How long is a hold?

A guest follows its Mac and cannot take a hold. On the Mac,
`spwn awake show` reports only Spwn's own hold.
The [page](internal/application/page.ts) draws that answer. Its `Sleeps normally`
label does not rule out a hold by another program.
The [power reader](internal/application/power.ts) uses `pmset` and the Mac's
own clock and time zone. A machine without `pmset` is refused. The page shows
the term and time remaining. It does not show start and end timestamps or
infer holds from other sleep settings.

A duration ranges from one minute through 24 hours. An end time such as
`until 18:00` refers to the next occurrence on the Mac's clock.
Unplugging ends an ordinary hold at the next successful power check. `--battery` requires
a battery. Even with it, [the power check](internal/domain/awake.ts) refuses or
ends a hold at 20% or less while on battery.

The guard checks power on a beat and tries to record why it ended a
hold. It does so even while the extension's switch is off or cannot be read. Low Power Mode and thermal pressure are not inputs. Normal engine
shutdown requests release.
On This Mac, `caffeinate -w` watches the engine process. Without a local
process to watch, a timed hold could last its full term after a crash.

## What happens to the lid?

`--lid` needs separate administrator approval to hold the lid awake and again
to let it sleep. A replacement lid request releases the earlier hold first.
Refusing the new request can leave no hold. The [shutdown hook](internal/application/awake.ts)
waits for the release attempt, but the [engine](../../../../apps/engine/README.md#what-ends-a-run)
can stop waiting. If release fails or the engine dies first, a saved
record lets a later startup try again. **Check that sleep was restored.**
The engine runs [two separate admin plans](extension.ts) to change `pmset`.
Approval for one expires with the plan. A build without the [desktop prompt](../../../../apps/engine/asking.ts)
can refuse the request before it runs. The recovery record can be set before
the change succeeds.

A failed release answers `awake.lid-still-held` and
`spwn awake off` tries it again. A normal reset keeps the record. A
[fresh start](../../../core/engine/memory/README.md#before-a-fresh-start) is refused while it stands.
These [Mac scenarios](../../../../specs/acceptance/awake/) still need real evidence.

Use [keep specs](specs/awake/keep/) for durations and [lid specs](specs/awake/lid/)
for what happens when the separate request fails. [Off specs](specs/awake/off/)
exercise release of a hold.
