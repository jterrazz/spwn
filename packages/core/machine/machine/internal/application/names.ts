import { phased, phasedOn } from '../../../../kernel/call/phased.ts';
import { managerOutput } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Machine } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';
import { Ordered } from './ordered.ts';
import { hosting } from './shown.ts';

// invariant: the names are checked and taken one act at a time: a create or a rename reads the fleet and writes its
// name in one step, so two acts never both find one name free.
export class Names extends Ordered {
    // invariant: a make holds the names for its claim alone, inside the claim its engine stages, and checks them
    // again under them before the claim writes its name.
    claimedOn(context: Context, check: () => Promise<void>): Context {
        const phases = phased(context);
        return phasedOn(context, {
            ...phases,
            claimed: async (work, image) =>
                await phases.claimed(
                    async () =>
                        await this.one(async () => {
                            await check();
                            return await work();
                        }),
                    image,
                ),
        });
    }
}

// invariant: the line of a rename says both names, whether it could be or not: the machine is listed under the last one
// alone, so its first is read nowhere else. One asked with a size says that it resized too.
export async function renamed(
    context: Context,
    host: Host,
    { machine, name, resizes }: { machine: Machine; name: string; resizes: boolean },
): Promise<void> {
    const said = `rename of ${machine.name} to ${name}`;
    managerOutput(context, { output: resizes ? `resize and ${said}` : said });
    await hosting(machine.name, host.rename(context, machine.id, name));
}
