# awake

Keep a machine from sleeping while work runs on it, and say when it is kept.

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
`awake show` reports only Spwn's own hold. Another program can still prevent sleep.
A duration ranges from one minute through 24 hours. An end time such as
`until 18:00` refers to the next occurrence on the Mac's clock.
Unplugging ends an ordinary hold at the next power check. `--battery` requires
a battery. Even with it, [the power check](internal/domain/awake.ts) refuses or
ends a hold at 20% or less while on battery.

## What happens to the lid?

`--lid` needs separate administrator approval to hold the lid awake and again
to let it sleep. A replacement lid request releases the earlier hold first.
Refusing the new request can leave no hold. On normal shutdown Spwn waits
for the release attempt. If that fails or the engine dies first, a saved
record lets the next startup try again. **Check that sleep was restored.**
These [Mac scenarios](../../specs/acceptance/awake/) still need real evidence.

Use [keep specs](specs/awake/keep/) for durations and [lid specs](specs/awake/lid/)
for what happens when the separate request fails. [Off specs](specs/awake/off/)
exercise release of a hold.
