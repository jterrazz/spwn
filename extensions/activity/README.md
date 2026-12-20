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
It measures back from the newest sample. Check its time before treating it as
current. The [history](contract/activity.ts) holds 1,440 samples. The default
interval is 60 seconds. A slower or missed sample changes the time covered.

[Busy](internal/domain/reading.ts) is load divided by processor count, expressed
as a percentage. It can exceed 100%. The [overload check](internal/domain/history.ts)
requires three consecutive samples strictly above the configured threshold
(90% by default). A gap breaks that run. Read
[history specs](specs/activity/history/) for retention and
[count specs](specs/activity/counts/) for gaps in the series.
