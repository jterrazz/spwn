import type { Asked, PageDocument, PageRead } from '@spwn/core/extension/display';

import type { Engine, Hypervisor, HypervisorRead } from '../../../application/gateway/engine.ts';
import type { Mac } from '../../../application/gateway/shell.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import { guided } from './guide.ts';
import { settings } from './settings.ts';

function drawn(document: PageDocument): PageRead {
    return { document, kept: false, state: 'read' };
}

// value: the page of the desktop's own a name opens, drawn from the hypervisor read, "not read" while none answered.
function own(
    page: string,
    asked: Asked,
    mac: Mac | undefined,
    shown: Hypervisor | undefined,
): PageDocument | undefined {
    return (
        guided(page, { hypervisor: shown ?? 'unread', mac, permissions: 'unread' }) ??
        (page === AROUND.settings ? settings(asked, 'unread', shown) : undefined)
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

/**
 * The engine of this tree, framed by the pages of the desktop's own: the Guide, its step This Mac checked from the
 * `mac` the shell read, and Settings, each drawn at once; the step This Mac and the tab Hypervisor are drawn again
 * once `hypervisor` answered the hypervisor the engine read of its own copy, its one read of the engine; every
 * permission on them says it was not read; every other page, every call and every line are the engine's. A page
 * closed is drawn no more.
 */
export function framed(engine: Engine, mac: Mac | undefined, hypervisor: HypervisorRead): Engine {
    return {
        ...engine,
        read: (page, asked, heard) => {
            const first = own(page, asked, mac, undefined);
            if (first === undefined) {
                return engine.read(page, asked, heard);
            }
            heard(drawn(first));
            if (!drawsHypervisor(page, asked)) {
                return () => undefined;
            }
            return hypervisor((shown) => {
                const again = own(page, asked, mac, shown);
                if (shown !== undefined && again !== undefined) {
                    heard(drawn(again));
                }
            });
        },
    };
}
