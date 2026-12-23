import { historyOf, remember, wire } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { silent } from '../../contract/servers.ts';
import { shown } from '../domain/check.ts';
import { asked, checked } from './servers.ts';

// value: the history of what the last checks answered, and how many in a row are silent before its owner is told.
export const watched = 'watched';
export const silences = 3;

const answer = wire.document('', { at: wire.integer(), check: wire.text(), health: wire.text() });

// value: how far apart two answers may be and still be in a row, in seconds.
const apart = 5 * 60;

// invariant: the check of a server that runs is asked once a minute, and what it answered is kept, never acted on: a
// check that is silent restarts nothing. A server with no check is asked nothing.
export async function watch(context: Context, machine: Machine, at: Date): Promise<void> {
    const check = await checked(context, machine);
    if (check === '' || !(await machine.turnedOn(context))) {
        return;
    }
    const health = await asked(context, machine, check);
    await remember(context, machine, watched, {
        at: Math.floor(at.getTime() / 1000),
        check: shown(check),
        health,
    });
}

// invariant: one silent check is no need: the last three of the check it has now must all be silent, each asked soon
// after the one before. A server that is stopped is asked nothing, so its silences of before the stop are no need.
export async function unanswered(
    context: Context,
    machine: Machine,
): Promise<readonly { readonly repair: string; readonly says: string }[]> {
    const check = shown(await checked(context, machine));
    const held = await historyOf(answer, context, machine, watched);
    const last = held.slice(-silences);
    const broken = last.slice(1).some((one, at) => one.at - (last[at]?.at ?? 0) > apart);
    if (
        broken ||
        last.length < silences ||
        last.some((one) => one.check !== check || one.health !== silent)
    ) {
        return [];
    }
    const { runs } = await machine.upheld(context);
    if (!runs) {
        return [];
    }
    return [
        {
            repair: `look at what serves it on ${machine.name()}; Spwn restarts nothing for a silent check`,
            says: `its check ${check} did not answer ${String(silences)} times in a row`,
        },
    ];
}
