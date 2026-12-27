import type { Left } from '../../../../kernel/call/stopped.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { recordTarget } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Deleted } from '../../contract/documents.ts';
import type { NameInput } from '../../contract/inputs.ts';
import { remove } from '../../contract/machines.ts';
import { noMachine } from '../../contract/modes.ts';
import type { Machine } from '../domain/machine.ts';
import type { Machines } from './machines.ts';
import { hosting } from './shown.ts';

// value: what a delete says when no guest was left to delete, and when only its name is no longer found.
const already = 'Its machine is already gone. Spwn forgot it.';
const unfound = 'No machine of that name is found any more. Spwn forgot its own record.';

// value: why the fetch of the image a machine was to be made from goes on once the machine is deleted.
const whys: Readonly<Record<Left['why'], string>> = {
    asked: 'it was asked for on its own',
    awaited: 'another machine waits for it',
    ending: 'it was told to end and has not ended yet',
};

// value: what a delete says of a fetch it did not end, by its image and why.
function goesOn({ image, why }: Left): string {
    return `The fetch of ${image} goes on: ${whys[why]}. \`${program} images list\` shows it.`;
}

// value: the machine a delete names, and whether only what Spwn kept of it is left: its guest is `gone`, or `unfound`
// where nothing kept can tell it from one that has another name now. None for a machine of the fleet.
export type Leaving = { readonly left?: 'gone' | 'unfound'; readonly machine: Machine };

// invariant: a word is a machine of the fleet first. A machine that is gone is looked for only when there is none.
export async function leaving(machines: Machines, context: Context, raw: string): Promise<Leaving> {
    try {
        return { machine: await machines.machine(context, raw) };
    } catch (error) {
        const { host } = machines;
        if (from(error).mode.code !== noMachine.code || host.gone === undefined) {
            throw error;
        }
        const found = await hosting(raw, host.gone(context, raw));
        if (found === undefined) {
            throw error;
        }
        return { left: found.known ? 'gone' : 'unfound', machine: found.machine };
    }
}

// value: a machine deleted, or forgotten when no guest was left to delete, which its note says.
export async function gone(
    machines: Machines,
    context: Context,
    input: NameInput,
): Promise<Deleted> {
    const { left, machine } = await leaving(machines, context, input.name);
    const { id, name } = machine;
    recordTarget(context, remove.name, name);
    const fetching = await hosting(name, machines.host.delete(context, id));
    await machines.reaching.spell(context).catch(() => undefined);
    if (left !== undefined) {
        return { id, name, note: left === 'gone' ? already : unfound };
    }
    return fetching ? { id, name, note: goesOn(fetching) } : { id, name };
}
