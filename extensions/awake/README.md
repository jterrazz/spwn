# awake

Keep a machine from sleeping while work runs on it, and say when it is kept.

## Owns

- The [keep, show and off calls](contract/awake.ts) and the
  [hold](internal/application/awake.ts) for a Mac.
- The [term](internal/domain/awake.ts), the power reading and the
  [additional request for the lid](internal/application/lid.ts).

## Never

- Treats a request for a timed hold as permission to change every power setting.
- Assumes that every Mac has a battery.

## How long is a hold?

A duration ranges from one minute through 24 hours. An end time such as
`until 18:00` refers to the next occurrence on the Mac's clock.
Use [keep specs](specs/awake/keep/) for durations and [lid specs](specs/awake/lid/)
for what happens when the separate request fails. [Off specs](specs/awake/off/)
exercise release of a hold.
