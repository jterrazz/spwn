import type { Extension } from '../../../../extension/extension.ts';
import { lent } from '../../../host/host.ts';
import { here, working } from './active.ts';
import type { Gate } from './active.ts';
import type { Job } from './life.ts';
import type { Looking } from './looked.ts';
import type { Opened } from './planned.ts';

// value: what the jobs of a program are held to beside the gate: the look at the machines a beat shares, and the jobs
// the program lists as releasing.
type Beating = { readonly looking: Looking | undefined; readonly releasing: readonly string[] };

// invariant: a job reaches its machine through the handle of the part that gave it, scoped by what that part declared,
// and is due every `every` seconds it says. Its handle is opened on the look of the beat, and a job that acts looks
// afresh at whatever it reads and does with it. It applies to a machine where its part is active by the one gate, as the
// tree lists its pages (a switch off stops its extension's work). One the program itself lists as releasing runs
// wherever its part applies, whatever its switch says or fails to say: a hold never outlives what ends it. An extension
// cannot ask it for its own job.
export function jobsOf(
    parts: readonly Extension[],
    open: Opened,
    gate: Gate,
    { looking, releasing }: Beating,
): readonly Job[] {
    return parts.flatMap((part) =>
        (part.jobs ?? []).map((job): Job => ({
            ...(job.acts === undefined ? {} : { acts: { bound: job.acts.bound } }),
            applies: async (context, machine) =>
                await (releasing.includes(`${part.name}.${job.name}`) ? here : working)(
                    gate,
                    context,
                    part,
                    machine,
                ),
            every: job.every,
            name: `${part.name}.${job.name}`,
            run: async (context, machine, at) => {
                await lent(part.name, await open(part)(context, machine), async (own) => {
                    await job.run(
                        job.acts === undefined ? context : (looking?.(context, false) ?? context),
                        own,
                        at,
                    );
                });
            },
        })),
    );
}
