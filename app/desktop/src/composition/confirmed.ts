import type { Action, Question } from '@spwn/core/extension/display';

import type { Answer, Ran } from '../application/fleet/gateway.ts';
import type { Acted, Confirmed, Engine } from '../application/gateway/engine.ts';
import type { Asked } from '../infrastructure/inbound/graphite/pages/guide/guiding.ts';

/** The engine as the Guide is handed it, framed by the desktop's own pages (`launch.ts`, `chosen`). */
export type Framed = Pick<Engine, 'act' | 'navigate' | 'read'>;

type Calling = Extract<Action, { readonly kind: 'call' }>;

// value: what a press says where the step it belongs to offers it no more.
const CLOSED = 'This step offers that no more: it reads macOS again.';

// value: what a press says where the act asks the owner's word and was given none it takes.
const UNCONFIRMED = 'Nothing was done: this asks your word first.';

/** The engine's remedy among the `actions` of the step that sets this account up for machines, while it hands one. */
export function remedyOf(actions: readonly Action[] | undefined): Calling | undefined {
    return actions?.find((action): action is Calling => action.kind === 'call');
}

/** The word the `remedy` asks before it runs, in the `question` its declaration writes; none where it asks none. */
export function askedOf(
    remedy: Calling | undefined,
    question: (call: string) => Question | undefined,
): Asked | undefined {
    if (remedy === undefined || remedy.asks.kind === 'none') {
        return undefined;
    }
    const words = question(remedy.call) ?? { detail: '', loses: '', title: `${remedy.label}?` };
    return { ...words, kind: remedy.asks.kind, verb: remedy.label };
}

function ranOf(acted: Acted): Ran {
    return acted.state === 'done'
        ? { kind: 'done', said: acted.says }
        : { kind: 'refused', said: acted.why };
}

// invariant: an act is confirmed by the word it asks and nothing else (ADR-023): none for one that asks none, the
// invariant: owner's yes for one that asks it, the name he typed for one that asks a name; any other answer is none.
function confirmedOf(wanted: Calling['asks'], answer: Answer | undefined): Confirmed | undefined {
    if (wanted.kind === 'none') {
        return { kind: 'none' };
    }
    if (wanted.kind === 'yes') {
        return answer?.kind === 'yes' ? { kind: 'yes' } : undefined;
    }
    return answer?.kind === 'typed' && answer.name !== ''
        ? { kind: 'name', name: answer.name }
        : undefined;
}

/**
 * An act of the Guide: the call a step of the desktop's own makes, handed to the frame as it is, with the owner's
 * `answer` to what it asks.
 */
// invariant: a press whose step offers it no more, or that lacks the word its act asks, is refused, and the engine is
// invariant: not called.
export async function made(
    engine: Framed,
    action: Action | undefined,
    answer?: Answer,
): Promise<Ran> {
    if (action?.kind !== 'call') {
        return { kind: 'refused', said: CLOSED };
    }
    const confirmed = confirmedOf(action.asks, answer);
    if (confirmed === undefined) {
        return { kind: 'refused', said: UNCONFIRMED };
    }
    const typed =
        confirmed.kind === 'name' && action.asks.kind === 'name' && action.target === undefined
            ? { [action.asks.input]: confirmed.name }
            : {};
    const acted = await engine.act({
        arguments: { ...action.arguments, ...typed },
        call: action.call,
        confirmed,
        ...(action.target === undefined ? {} : { target: action.target }),
    });
    return ranOf(acted);
}
