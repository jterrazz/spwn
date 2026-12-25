import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { buildGuestOf, nextGuestOf } from '../../domain/image.ts';
import { standing } from './foretold.ts';
import { folded } from './found.ts';
import type { Naming } from './found.ts';
import { remainsOf, strangersOf } from './halves.ts';
import type { Copying } from './halves.ts';
import { buildsLeft } from './interrupted.ts';
import type { Remains } from './interrupted.ts';
import { fetchesLeft } from './orphans.ts';

// value: all that interrupted builds and updates left on this Mac.
export async function everyLeft(context: Context, at: Copying): Promise<readonly Remains[]> {
    return [
        ...(await fetchesLeft(context, at)),
        ...(await buildsLeft(context, at)),
        ...(await remainsOf(context, at)),
        ...(await strangersOf(context, at)),
    ];
}

// value: the guests a make of that image could have made that are there: the one it is built in, its copy, and its own
// name while no whole image stands under it. A machine is never one.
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
        }
    }
    return there;
}
