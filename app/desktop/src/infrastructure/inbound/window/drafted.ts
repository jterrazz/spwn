import type { Navigation, NavigationGroup, PageRead } from '@spwn/core/extension/display';

import type { Space } from '../../../application/gateway/engine.ts';
import { first, spaceOf } from '../../../application/navigation/state.ts';

// value: the spaces beta 1.0 leaves for later, each by the name the switch gives it (DECISIONS "beta 1.0 is the
// Machine domain alone"): the desktop keeps its three spaces, and draws each of these as one page it writes alone.
const DRAFTED: Readonly<Partial<Record<Space, string>>> = { agent: 'Agent', os: 'OS' };

function tree(space: Space): readonly NavigationGroup[] {
    return [{ entries: [{ label: 'Overview', mark: 'grid', nested: false, page: first(space) }] }];
}

// invariant: whatever the engine says of a space left for later, its tree is its first page alone.
/** The navigation as the window draws it: the engine's, with each space left for later reduced to its first page. */
export function drafted(navigation: Navigation<Space>): Navigation<Space> {
    return { ...navigation, agent: tree('agent'), os: tree('os') };
}

// invariant: a page of a space left for later is never asked of the engine: the window writes it, the space's name and
// that it comes after the beta, as a page read now and kept from nothing.
/** The page the window writes for a page of a space left for later; none for any other page. */
export function placeholder(page: string): PageRead | undefined {
    const space = spaceOf(page);
    const name = space === undefined ? undefined : DRAFTED[space];
    if (name === undefined) {
        return undefined;
    }
    return {
        document: {
            blocks: [
                { detail: 'Coming after the beta.', kind: 'notice', title: name, tone: 'plain' },
            ],
            says: `${name} · Coming after the beta.`,
        },
        kept: false,
        state: 'read',
    };
}
