import type { PageRead } from '@spwn/core/extension/display';

import { UNMARKED } from '../../../application/gateway/engine.ts';
import type { MarkedRead, Marking } from '../../../application/gateway/engine.ts';
import type { Guided, Walk } from './granted.ts';

// value: the code of a page the engine could not name because the machines could not be listed.
const FLEET_UNREAD = 'navigation.fleet-unread';

// value: the setup step of a home the engine refused for want of the owner's marker, which the reference's walk has
// value: not, since the demo's Mac holds it: it makes the marker by the engine's own setup call, as `spwn init` does.
const STEP: Walk = [
    'machines',
    'Machines on This Mac',
    'Spwn runs machines of its own on this Mac once this account is set up for them.',
    'Setting up marks this account as the one whose engine runs machines here: Spwn makes the file ~/.config/spwn-next/own-machines, as spwn init does, and names this Mac. Until then no machine is listed or made here.',
    undefined,
    ['warn', 'Not set up'],
    'needed to run machines',
];

// value: the setup step once the engine made the marker.
const MADE: Walk = [
    'machines',
    'Machines on This Mac',
    STEP[2],
    "Set up: Spwn runs machines of its own in this account. This Mac's machines are listed under Machines.",
    'ok',
    ['ok', 'Set up'],
    STEP[6],
];

/** The walk with the setup step before its last, missing or made (plan amendment 156, R7); none leaves it as it is. */
export function walkOf(walk: readonly Walk[], machines: Guided['machines']): readonly Walk[] {
    if (machines === undefined) {
        return walk;
    }
    return [...walk.slice(0, -1), machines === 'made' ? MADE : STEP, ...walk.slice(-1)];
}

/** An engine that also reads whether this account holds the owner's marker; one that reads none has no setup step. */
export type Marks = { readonly marked?: MarkedRead };

/**
 * The setup step of a home with no marker, as the window holds it: the marker read by `read` at the first page and
 * again once the engine's setup call is done, `changed` told each time a read says something (plan amendment 156,
 * QA-FINAL's R7).
 */
export class SetUp {
    readonly #changed: () => void;
    readonly #read: MarkedRead | undefined;
    #asked = false;
    #marking: Marking | undefined;
    #unmarked = false;

    constructor(read: MarkedRead | undefined, changed: () => void) {
        this.#read = read;
        this.#changed = changed;
    }

    first(): void {
        if (!this.#asked) {
            this.#asked = true;
            this.again();
        }
    }

    // invariant: the marker is read by the engine's refusal of the machines and nothing else; a read that says neither
    // invariant: keeps what was read before it.
    again(): void {
        this.#read?.((marking) => {
            if (marking === undefined) {
                return;
            }
            this.#marking = marking;
            this.#unmarked ||= marking.state === 'unmarked';
            this.#changed();
        });
    }

    // invariant: the setup step is in the Guide while the marker is read missing, and stays, said made, once it is read
    // invariant: there after being missing; a home read holding it from the first, or never read, has no such step.
    machines(): Guided['machines'] {
        if (this.#marking?.state === 'unmarked') {
            return 'unmarked';
        }
        return this.#unmarked && this.#marking?.state === 'marked' ? 'made' : undefined;
    }

    // invariant: a page refused because the machines could not be listed, in a home whose machines the engine refused
    // invariant: for want of the owner's marker, is said refused for that, by its code and in its sentence, so the window
    // invariant: offers the setup step there; every other read is the engine's as it said it.
    unlisted(read: PageRead): PageRead {
        const marking = this.#marking;
        return read.state === 'unread' &&
            read.marked === FLEET_UNREAD &&
            marking?.state === 'unmarked'
            ? { marked: UNMARKED, state: 'unread', why: marking.why }
            : read;
    }
}
