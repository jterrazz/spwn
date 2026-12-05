import type { Asked, Outcome, PageDocument, PageRead } from '@spwn/core/extension/display';

import type {
    Call,
    Engine,
    Hypervisor,
    HypervisorRead,
} from '../../../application/gateway/engine.ts';
import type { Mac, Permissions, Reached } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { NETWORK, NO_MACHINE, NOT_ALLOWED, PANE } from './granted.ts';
import type { Guided } from './granted.ts';
import { guided, NAMING } from './guide.ts';
import { SetUp } from './marked.ts';
import type { Marks } from './marked.ts';
import { settings } from './settings.ts';

/**
 * What the shell lets the pages of the desktop's own do with the permissions of macOS: `read` them, each time a page
 * that says them is opened, none when nothing could be read; `allow`, which has macOS ask the owner whether the app
 * may post notifications; `reach`, which tries Local Network once and answers what it found; and `open`, which opens
 * System Settings on the pane of Local Network.
 */
export type Permitted = {
    readonly allow: () => void;
    readonly open: () => void;
    readonly reach: () => Promise<Reached>;
    readonly read: (heard: (read: Permissions | undefined) => void) => () => void;
};

// value: the call of the permissions' buttons, the Allow the owner presses for the notifications, and what the window
// value: says once it has macOS ask.
const ASKED = 'permissions.ask';
const ASKING = 'macOS asks you now whether Spwn Next may post notifications';

// value: what a press of Local Network's Ask became, by what the try found.
const TRIED: Readonly<Record<Exclude<Reached, 'untried'>, Outcome>> = {
    allowed: {
        says: 'Local Network is allowed: Spwn reached a machine that runs on this Mac.',
        state: 'done',
    },
    dropped: { state: 'refused', why: `${NOT_ALLOWED}.` },
    'no-machine': { state: 'refused', why: NO_MACHINE },
    unread: { state: 'refused', why: 'Not read: the try answered nothing Spwn can read.' },
};

// value: what a press of the button to the pane of Local Network says.
const PANED: Outcome = {
    says: 'System Settings opens on Privacy & Security → Local Network',
    state: 'done',
};

// invariant: on the engine path the window answers the permissions' buttons itself, through the shell: Allow for the
// invariant: notifications, Local Network's Ask, which tries it once, and its button to System Settings; any other call
// invariant: is the engine's. Once a try answered, every open page that says the permissions reads them again.
async function permitting(
    call: Call,
    permitted: Permitted,
    again: () => void,
): Promise<Outcome | undefined> {
    if (call.call !== ASKED) {
        return undefined;
    }
    if (call.target === 'Notifications') {
        permitted.allow();
        return { says: ASKING, state: 'done' };
    }
    if (call.target !== NETWORK) {
        return undefined;
    }
    if (call.arguments[PANE] !== undefined) {
        permitted.open();
        return PANED;
    }
    const found = await permitted.reach();
    again();
    return found === 'untried' ? TRIED.unread : TRIED[found];
}

function drawn(document: PageDocument): PageRead {
    return { document, kept: false, state: 'read' };
}

type Known = {
    readonly permissions: Permissions | undefined;
    readonly shown: Hypervisor | undefined;
};

// value: what the desktop holds of the engine's answers to its own acts: the setup step's state and the name kept.
type Held = { readonly machines: Guided['machines']; readonly named: string | undefined };

// value: the page of the desktop's own a name opens, drawn from what was read so far, "not read" while none answered,
// value: and the name the engine kept for this Mac once the Guide saved one.
function own(
    page: string,
    asked: Asked,
    mac: Mac | undefined,
    known: Held & Known,
): PageDocument | undefined {
    const permissions = known.permissions ?? 'unread';
    const given: Guided = {
        hypervisor: known.shown ?? 'unread',
        mac,
        permissions,
        ...(known.machines === undefined ? {} : { machines: known.machines }),
        ...(known.named === undefined ? {} : { named: known.named }),
    };
    return (
        guided(page, given) ??
        (page === AROUND.settings ? settings(asked, permissions, known.shown) : undefined)
    );
}

// invariant: the name the Guide saved is the one typed, once the engine said it kept it, never before nor on a refusal
// invariant: (QA-FINAL's R9).
function keptName(call: Call, outcome: Outcome): string | undefined {
    const typed = call.arguments.name ?? '';
    return call.call === NAMING && outcome.state === 'done' && typed !== '' ? typed : undefined;
}

// invariant: the hypervisor is asked only by the two pages that draw it, the Guide's step This Mac and the tab
// invariant: Hypervisor of Settings: each ask reads Tart's copy whole, so no other page pays for it.
function drawsHypervisor(page: string, asked: Asked): boolean {
    return (
        page === `${AROUND.guide}/this-mac` ||
        (page === AROUND.settings && asked.tabs === 'hypervisor')
    );
}

// invariant: every step of the Guide reads the permissions, its Ready sums them, and so does the tab Permissions.
function drawsPermissions(page: string, asked: Asked): boolean {
    return page !== AROUND.settings || asked.tabs !== 'hypervisor';
}

// value: the name the engine kept for this Mac once the Guide saved one, the setup step of a home with no marker, and
// value: the open pages of the desktop's own, each drawn again when one of them changes.
type Naming = {
    named: string | undefined;
    readonly drawnAgain: Set<() => void>;
    readonly setUp: SetUp;
};

function redrawn(naming: Naming): void {
    for (const redraw of naming.drawnAgain) {
        redraw();
    }
}

// value: nothing named yet, and the setup step drawing every open page of the desktop's own again when it changes.
function namingOf(marked: Marks['marked']): Naming {
    const naming: Naming = {
        drawnAgain: new Set(),
        named: undefined,
        setUp: new SetUp(marked, () => {
            redrawn(naming);
        }),
    };
    return naming;
}

function heldBy(naming: Naming): Held {
    return { machines: naming.setUp.machines(), named: naming.named };
}

// invariant: the window answers the permissions' buttons through the shell and every other call through the engine;
// invariant: a name the engine kept is held and every open page of the desktop's own drawn again with it, and once the
// invariant: engine's setup call is done the marker it makes is read again (plan amendment 156, R7).
function acting(
    engine: Engine,
    permitted: Permitted | undefined,
    rereadAll: () => void,
    naming: Naming,
): Engine['act'] {
    return async (call) => {
        const outcome =
            (permitted === undefined ? undefined : await permitting(call, permitted, rereadAll)) ??
            (await engine.act(call));
        const kept = keptName(call, outcome);
        if (kept !== undefined) {
            naming.named = kept;
            redrawn(naming);
        }
        if (call.call === NAMING && outcome.state === 'done') {
            naming.setUp.again();
        }
        return outcome;
    };
}

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, and Settings, each drawn at once; the step This Mac and the tab Hypervisor are drawn again
 * once `hypervisor` answered the hypervisor the engine read of its own copy, its one read of the engine; the steps
 * that ask macOS and the tab Permissions are drawn again once the shell `permitted` read them, and say they were not
 * read until then, or where no shell reads them. Allow for the notifications, Local Network's Ask and its button to
 * System Settings are handed to the shell; every other
 * page, every call and every line are the engine's. A page closed is drawn no more. The marker of the owner's own
 * machines is read once, by the engine's `marked`, at the first page, and again once the engine's setup call is done:
 * while it is missing the Guide walks through its setup step, and a page the engine could not name for want of the
 * machines says so by the marker's code.
 */
export function framed(
    engine: Engine & Marks,
    mac: Mac | undefined,
    hypervisor: HypervisorRead,
    permitted?: Permitted,
): Engine {
    const open = new Set<() => void>();
    const naming = namingOf(engine.marked);
    const rereadAll = (): void => {
        for (const reread of open) {
            reread();
        }
    };
    return {
        ...engine,
        act: acting(engine, permitted, rereadAll, naming),
        read: (page, asked, heard) => {
            naming.setUp.first();
            let known: Known = { permissions: undefined, shown: undefined };
            const first = own(page, asked, mac, { ...known, ...heldBy(naming) });
            if (first === undefined) {
                return engine.read(page, asked, (read) => {
                    heard(naming.setUp.unlisted(read));
                });
            }
            heard(drawn(first));
            const again = (now: Known): void => {
                known = now;
                const document = own(page, asked, mac, { ...known, ...heldBy(naming) });
                if (document !== undefined) {
                    heard(drawn(document));
                }
            };
            const redraw = (): void => {
                again(known);
            };
            naming.drawnAgain.add(redraw);
            const shownStop = drawsHypervisor(page, asked)
                ? hypervisor((shown) => {
                      if (shown !== undefined) {
                          again({ ...known, shown });
                      }
                  })
                : undefined;
            const readStop =
                permitted === undefined || !drawsPermissions(page, asked)
                    ? undefined
                    : reading(permitted, open, (permissions) => {
                          again({ ...known, permissions });
                      });
            return () => {
                naming.drawnAgain.delete(redraw);
                shownStop?.();
                readStop?.();
            };
        },
    };
}

// invariant: a page that says the permissions reads them at once, and again each time a try asks every open page to;
// invariant: closed, it hears nothing more and is asked no more.
function reading(
    permitted: Permitted,
    open: Set<() => void>,
    heard: (permissions: Permissions) => void,
): () => void {
    const once = (): (() => void) =>
        permitted.read((permissions) => {
            if (permissions !== undefined) {
                heard(permissions);
            }
        });
    let stop = once();
    const reread = (): void => {
        stop();
        stop = once();
    };
    open.add(reread);
    return () => {
        stop();
        open.delete(reread);
    };
}
