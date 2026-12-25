import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { buildGuestOf, nextGuestOf } from '../../domain/image.ts';
import { standing } from './foretold.ts';
import { folded, foundAt } from './found.ts';
import type { Naming } from './found.ts';
import { remainsOf, strangersOf } from './halves.ts';
import type { Copying } from './halves.ts';
import { buildsLeft } from './interrupted.ts';
import type { Remains } from './interrupted.ts';
import { fetchesLeft } from './orphans.ts';
import { pendingLeft } from './pending.ts';

// value: what the records of interrupted builds and updates say was left on this Mac.
export async function recordedLeft(context: Context, at: Copying): Promise<readonly Remains[]> {
    return [
        ...(await fetchesLeft(context, at)),
        ...(await buildsLeft(context, at)),
        ...(await pendingLeft(context, at)),
        ...(await remainsOf(context, at)),
    ];
}

// value: all that interrupted builds and updates left on this Mac, and the guests no record names under their names.
export async function everyLeft(context: Context, at: Copying): Promise<readonly Remains[]> {
    const recorded = await recordedLeft(context, at);
    const names = new Set(recorded.map(({ name }) => name));
    const strangers = await strangersOf(context, at);
    return [...recorded, ...strangers.filter(({ name }) => !names.has(name))];
}

// value: what needs its owner, among what was left.
export function urgent(all: readonly Remains[]) {
    return all.filter((one) => one.urgent).map(({ repair, says }) => ({ repair, says }));
}

// value: whether a record a make of that image wrote is still there. One nothing can read counts, and one of an image
// that was whole does not: only its guest is gone.
async function recordedAt(
    context: Context,
    at: Naming,
    name: string,
    image: string,
): Promise<boolean> {
    if (name === buildGuestOf(image)) {
        return (await at.holds?.(context, name)) === 'build';
    }
    const { record, recorded } = await foundAt(context, at, name);
    return recorded && (name !== image || record === undefined || record.fetched === '');
}

// value: what a make of that image could have made that is there, a guest by its name and a record left alone as one:
// the guest it is built in, its copy, and its own name while no whole image stands under it. A machine is never one.
export async function madeFor(
    context: Context,
    at: Naming,
    name: string,
): Promise<readonly string[]> {
    const whole = (await standing(context, at, name)) !== undefined;
    const names = [...(whole ? [] : [name]), nextGuestOf(name), buildGuestOf(name)];
    const guests = await at.opened.guests(context);
    const there: string[] = [];
    for (const one of names) {
        const found = guests.some((guest) => folded(guest.name) === one);
        if (found && (await at.holds?.(context, one)) !== 'machine') {
            there.push(one);
        } else if (!found && (await recordedAt(context, at, one, name))) {
            there.push(`the record of ${one}`);
        }
    }
    return there;
}
