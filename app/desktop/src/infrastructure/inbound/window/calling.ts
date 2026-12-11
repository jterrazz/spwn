import type { Asked, Navigation, PageRead } from '@spwn/core/extension/display';

import type {
    Acted,
    Confirmed,
    Engine,
    EngineLine,
    Space,
} from '../../../application/gateway/engine.ts';
import { opened } from '../../../application/navigation/state.ts';
import type { Navigated } from '../../../application/navigation/state.ts';
import { heard, MAKE, standing } from '../../../application/operations/state.ts';
import type { Operation, Operations } from '../../../application/operations/state.ts';
import { called, given } from './formed.ts';
import { openedBy } from './left.ts';
import type { Act } from './moves.ts';
import type { Planning } from './planned.ts';
import { SILENT, telling } from './reached.ts';
import type { Calling, Commanding, Holding as Holds, Told } from './reached.ts';
import { retypedOf } from './retyped.ts';
import type { Retyped } from './retyped.ts';

/**
 * What the desktop draws: the line of the engine, its navigation, where the desktop is, the open page as read and
 * what was `asked` of it, the page `beneath` it as read while the open one is drawn over another, the call that is
 * `asking` to be confirmed, the plan its sheet shows first when it is `planning`, what its sheet was answered and
 * `retyped` when it is asked again, the calls still `pending`, what the last one became, the `command` a machine
 * is asked in its sheet, and the `operations` the engine's feed told.
 */
export type Held = {
    readonly asked: Asked;
    readonly asking: Calling | undefined;
    readonly beneath: PageRead | undefined;
    readonly command: Commanding | undefined;
    readonly line: EngineLine;
    readonly navigation: Navigation<Space>;
    readonly operations: Operations;
    readonly pending: readonly string[];
    readonly planning: Planning | undefined;
    readonly read: PageRead;
    readonly retyped: Retyped | undefined;
    readonly state: Navigated;
    readonly told: Told;
};

type Holding = Holds<Held>;

// value: what a sheet holds while none asks, and what one newly asked starts from: no plan read, nothing retyped.
export const UNASKED = { planning: undefined, retyped: undefined } as const;

function settled(outcome: Acted): Told {
    return outcome.state === 'done'
        ? { says: outcome.says, state: 'done' }
        : { says: outcome.why, state: 'refused' };
}

/**
 * The feed of the operations held by the desk for its life: each line of it held in the store, and one ended that the
 * owner dismissed; `close` stops it.
 */
export function feeding(
    engine: Engine,
    { hold, now }: Holding,
): { readonly close: () => void; readonly forget: (id: string) => void } {
    const close =
        engine.operations?.((fed) => {
            hold({ ...now(), operations: heard(now().operations, fed) });
        }) ?? (() => undefined);
    return {
        close,
        forget: (id) => {
            hold({ ...now(), operations: heard(now().operations, { id, kind: 'dismissed' }) });
        },
    };
}

/** A call made: the button pressed, and what the owner confirmed. */
export type Made = { readonly action: Calling; readonly confirmed: Confirmed };

// invariant: a call that lasts is pending only until the engine acks it (LONG-ACTIONS section 5.1): its operation is
// invariant: then held in the store at once, so its place draws it before the feed tells it, and New machine opens the
// invariant: page of the machine it makes, which draws its progress (plan amendment 162: its sheet closes at the ack).
// invariant: a make keeps the name the owner typed for it, which its skeleton row says (plan amendment 157).
function acked(act: Act, { hold, now }: Holding, operation: Operation, made: Made): void {
    const name = called(made.action);
    const told = heard(now().operations, { kind: 'changed', operation });
    const typed = made.confirmed.kind === 'name' ? made.confirmed.name : undefined;
    hold({
        ...now(),
        operations:
            operation.call === MAKE && typed !== undefined
                ? heard(told, { id: operation.id, kind: 'named', name: typed })
                : told,
        pending: now().pending.filter((each) => each !== name),
    });
    if (operation.call === MAKE && operation.target.name !== '') {
        act((state) => opened(state, `machine/${operation.target.name}`));
    }
}

// invariant: an operation the owner cancelled ends in the window's own sentence, read from its state as the feed told
// invariant: it (cancelling, or cancelled), never in the words of the refusal its call answered (LA-L8 F5): the window
// invariant: spells no engine code (E-02).
function cancelledOf(
    operations: Operations,
    begun: Operation | undefined,
    outcome: Acted,
): Operation | undefined {
    if (begun === undefined || outcome.state !== 'refused') {
        return undefined;
    }
    const held = operations.all.find((one) => one.id === begun.id);
    return held?.state === 'cancelling' || held?.state === 'cancelled'
        ? { ...held, state: 'cancelled' }
        : undefined;
}

// invariant: a call is pending from the moment it is made to the engine's ack or answer, and what it became is held
// invariant: once it answers. It carries what the owner confirmed. A call that made something to look at opens its
// invariant: page, which says what was made in place of the window. A call whose sheet typed what it is made with,
// invariant: refused before any ack while the desktop stayed on its page and no other sheet asks, is asked again in
// invariant: its sheet, what was typed kept and the refusal drawn there, so nothing is typed twice (plan amendment 135,
// invariant: N6); an operation refused once begun keeps the engine's words as its failure's. What it became is said
// invariant: in the window of the app the holding names, `app`.
export async function calling(
    engine: Engine,
    act: Act,
    made: Made,
    holding: Holding & { readonly app: string },
): Promise<void> {
    const { app, hold, now } = holding;
    const name = called(made.action);
    const { page } = now().state;
    hold({
        ...now(),
        ...UNASKED,
        asking: undefined,
        pending: [...now().pending, name],
        told: SILENT,
    });
    let begun: Operation | undefined;
    const outcome = await engine.act(
        {
            arguments: given(made.action, made.confirmed),
            call: made.action.call,
            confirmed: made.confirmed,
            ...(made.action.target === undefined ? {} : { target: made.action.target }),
        },
        (operation) => {
            begun = operation;
            acked(act, holding, operation, made);
        },
    );
    const pending = now().pending.filter((each) => each !== name);
    const retyped = retypedOf(made.action, made.confirmed, outcome);
    const again = now().asking === undefined && now().state.page === page;
    if (begun === undefined && retyped !== undefined && again) {
        hold({ ...now(), asking: made.action, pending, retyped, told: SILENT });
        return;
    }
    const cancelled = cancelledOf(now().operations, begun, outcome);
    const operations =
        begun !== undefined && outcome.state === 'refused' && cancelled === undefined
            ? heard(now().operations, { id: begun.id, kind: 'failed', why: outcome.why })
            : now().operations;
    hold({ ...now(), operations, pending });
    telling(
        holding,
        cancelled === undefined
            ? settled(outcome)
            : { says: standing(cancelled, undefined, app), state: 'done' },
    );
    const to = openedBy(made.action, outcome);
    if (to !== undefined) {
        act((state) => opened(state, to));
    }
}
