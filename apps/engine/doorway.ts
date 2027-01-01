import type { Core } from '@spwn/core/engine/engine';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Bound } from './bounded.ts';
import { Door } from './door.ts';
import type { Faced } from './faced.ts';
import { Sessions } from './session.ts';
import type { Ways } from './session.ts';

// value: what the engine is handed for the machines that ask it: their doors, and what a session of one goes through.
export type Doorway = Ways & { readonly doors?: Core['doors'] };

// value: the door of each machine begun, with the guarded calls it answers and the sessions it opens, whose calls are
// put behind the gate one by one.
export function doorway(
    answers: readonly Handler[],
    fields: Doorway & Omit<Faced, 'log' | 'now'> & { readonly calls: readonly Handler[] },
    given: Pick<Faced, 'log' | 'now'> & {
        readonly bound: Bound;
        readonly serving: Context;
        readonly watching: Context;
    },
): void {
    const { wait } = given.bound;
    const sessions = new Sessions({ ...fields, ...given, wait });
    new Door(answers, { ...given, sessions, wait }).begin(given.serving, fields.doors);
}
