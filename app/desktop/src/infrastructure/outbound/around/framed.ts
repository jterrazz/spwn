import type { Asked, PageDocument, PageRead } from '@spwn/core/extension/display';

import type { Engine, Hypervisor, HypervisorRead } from '../../../application/gateway/engine.ts';
import type { Mac, Permissions } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { guided } from './guide.ts';
import { settings } from './settings.ts';

/**
 * What the shell lets the pages of the desktop's own do with the permissions of macOS: `read` them, each time a page
 * that says them is opened, none when nothing could be read; and `allow`, which has macOS ask the owner whether the
 * app may post notifications.
 */
export type Permitted = {
    readonly allow: () => void;
    readonly read: (heard: (read: Permissions | undefined) => void) => () => void;
};

// value: the call and the permission of the Allow the owner presses for the notifications, and what the window says
// value: once it has macOS ask.
const ALLOWED = { call: 'permissions.ask', target: 'Notifications' } as const;
const ASKING = 'macOS asks you now whether Spwn Next may post notifications';

function drawn(document: PageDocument): PageRead {
    return { document, kept: false, state: 'read' };
}

type Known = {
    readonly permissions: Permissions | undefined;
    readonly shown: Hypervisor | undefined;
};

// value: the page of the desktop's own a name opens, drawn from what was read so far, "not read" while none answered.
function own(page: string, asked: Asked, mac: Mac | undefined, known: Known): PageDocument | undefined {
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

// invariant: the permissions are read by every step of the Guide, whose Ready sums them, and by the tab Permissions
// invariant: of Settings; reading them asks macOS nothing it would show.
function drawsPermissions(page: string, asked: Asked): boolean {
    return page !== AROUND.settings || asked.tabs !== 'hypervisor';
}

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, and Settings, each drawn at once; the step This Mac and the tab Hypervisor are drawn again
 * once `hypervisor` answered the hypervisor the engine read of its own copy, its one read of the engine; the steps
 * that ask macOS and the tab Permissions are drawn again once the shell `permitted` read them, and say they were not
 * read until then, or where no shell reads them. Allow for the notifications is handed to the shell; every other
 * page, every call and every line are the engine's. A page closed is drawn no more.
 */
export function framed(
    engine: Engine,
    mac: Mac | undefined,
    hypervisor: HypervisorRead,
    permitted?: Permitted,
): Engine {
    return {
        ...engine,
        act: async (call) => {
            if (
                permitted === undefined ||
                call.call !== ALLOWED.call ||
                call.target !== ALLOWED.target
            ) {
                return await engine.act(call);
            }
            permitted.allow();
            return { says: ASKING, state: 'done' };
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
            const stops = [
                drawsHypervisor(page, asked)
                    ? hypervisor((shown) => {
                          if (shown !== undefined) {
                              again({ ...known, shown });
                          }
                      })
                    : undefined,
                permitted !== undefined && drawsPermissions(page, asked)
                    ? permitted.read((permissions) => {
                          if (permissions !== undefined) {
                              again({ ...known, permissions });
                          }
                      })
                    : undefined,
            ];
            return () => {
                for (const stop of stops) {
                    stop?.();
                }
            };
        },
    };
}
