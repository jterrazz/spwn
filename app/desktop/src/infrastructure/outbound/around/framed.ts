import type { Asked, Outcome, PageDocument, PageRead } from '@spwn/core/extension/display';

import type {
    Call,
    Engine,
    Hypervisor,
    HypervisorRead,
} from '../../../application/gateway/engine.ts';
import type { Mac, Permissions, Reached } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { NETWORK, NO_NETWORK, NOT_ALLOWED, PANE } from './granted.ts';
import { guided } from './guide.ts';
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
        says: 'Local Network is allowed: Spwn reached the network of its machines.',
        state: 'done',
    },
    dropped: { state: 'refused', why: `${NOT_ALLOWED}.` },
    'no-network': { state: 'refused', why: `Not tried. ${NO_NETWORK}` },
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

// value: the page of the desktop's own a name opens, drawn from what was read so far, "not read" while none answered.
function own(
    page: string,
    asked: Asked,
    mac: Mac | undefined,
    known: Known,
): PageDocument | undefined {
    const permissions = known.permissions ?? 'unread';
    return (
        guided(page, { hypervisor: known.shown ?? 'unread', mac, permissions }) ??
        (page === AROUND.settings ? settings(asked, permissions, known.shown) : undefined)
    );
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

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, and Settings, each drawn at once; the step This Mac and the tab Hypervisor are drawn again
 * once `hypervisor` answered the hypervisor the engine read of its own copy, its one read of the engine; the steps
 * that ask macOS and the tab Permissions are drawn again once the shell `permitted` read them, and say they were not
 * read until then, or where no shell reads them. Allow for the notifications, Local Network's Ask and its button to
 * System Settings are handed to the shell; every other
 * page, every call and every line are the engine's. A page closed is drawn no more.
 */
export function framed(
    engine: Engine,
    mac: Mac | undefined,
    hypervisor: HypervisorRead,
    permitted?: Permitted,
): Engine {
    const open = new Set<() => void>();
    const rereadAll = (): void => {
        for (const reread of open) {
            reread();
        }
    };
    return {
        ...engine,
        act: async (call) => {
            const outcome =
                permitted === undefined ? undefined : await permitting(call, permitted, rereadAll);
            return outcome ?? (await engine.act(call));
        },
        read: (page, asked, heard) => {
            let known: Known = { permissions: undefined, shown: undefined };
            const first = own(page, asked, mac, known);
            if (first === undefined) {
                return engine.read(page, asked, heard);
            }
            heard(drawn(first));
            const again = (now: Known): void => {
                known = now;
                const document = own(page, asked, mac, known);
                if (document !== undefined) {
                    heard(drawn(document));
                }
            };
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
