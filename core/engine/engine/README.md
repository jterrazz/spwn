# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

## Owns

- [Composition](composition.ts) brings the parts together with the services of this Mac.
- The [active check](internal/application/active.ts) uses machine facts and switches to
  decide where a part applies. The [handle](internal/application/handle.ts) limits
  what the part can ask for.
- [Beats](internal/application/beats.ts) schedule jobs per machine and signal cancellation.

## Never

- Picks the set of extensions. The [program](../../../app/engine/README.md) supplies it.
- Reaches into a machine brick to obtain the fleet. Its [space](internal/application/spaces.ts)
  supplies those operations.

## Where should I look first?

| Symptom                                             | Start with                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A contribution is missing or conflicts with another | [Parts](internal/application/parts.ts) and [composition specs](specs/engine/composed/)                        |
| A file value appears to be ignored                  | [Configuration](internal/application/configuration.ts) and [configuration specs](specs/engine/configuration/) |
| A protocol test refuses a call across a link        | [Channel groups](internal/application/channels.ts) and [channel specs](specs/engine/channels/)                |

## When can work be refused?

[Composition](internal/application/parts.ts) checks contributions before dispatch.
A duplicate [configuration section](internal/application/configuration.ts)
can prevent startup. Check the engine's [starting directory](../../../docs/reference/configuration.md)
when a previously working build will no longer open.

A machine's facts and [switches](internal/application/switches.ts) can exclude
a part even after composition succeeds. For jobs, distinguish the interval
from the time allowed to run. A reading gets at most 30 seconds or its shorter
interval. A job that acts supplies its own bound. A tick at or past the deadline
signals cancellation and the engine stops waiting. A handler that ignores
its signal can still be running.
