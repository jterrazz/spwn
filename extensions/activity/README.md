# activity

See how hard a machine works, now and over the last hours.

## Owns

- The [sampling job and history](extension.ts) for each machine.
- The [meter](internal/application/gateway/meter.ts) and the
  [samples](internal/application/samples.ts) used to show load, memory, disk and rates.
- The [page](internal/infrastructure/page/activity.ts) drawn from those readings.

## Never

- Treats a missing counter as a measurement of zero.
- Subtracts two readings without checking that the pair can yield a rate.

## Which interval does the page show?

The [call](contract/activity.ts) accepts `6m`, `1h` and `24h`.
It measures back from the newest sample. Read
[history specs](specs/activity/history/) for retention and
[count specs](specs/activity/counts/) for gaps in the series.
