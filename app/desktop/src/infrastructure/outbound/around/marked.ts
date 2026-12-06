import type { Action, Navigation } from '@spwn/core/extension/display';

import type { Space } from '../../../application/gateway/engine.ts';
import type { Guided, Walk } from './granted.ts';

// value: the engine's call that makes this account the one whose engine runs machines of its own, by its name, as
// value: `NAMING` names the one that names this Mac.
export const OWN = 'setup.own';

// value: the setup step of a home the engine could not list the machines of for want of the owner's marker, which the
// value: reference's walk has not, since the demo's Mac holds it.
const STEP: Walk = [
    'machines',
    'Machines on This Mac',
    'Spwn runs machines of its own on this Mac once this account is set up for them.',
    'Setting up makes this account the one whose engine runs machines on this Mac, on its own tart: Spwn makes its marker, the file own-machines in the folder of its settings, once you say yes. Only one account of a Mac should. Until then no machine is listed or made here.',
    undefined,
    ['warn', 'Not set up'],
    'needed to run machines',
];

// value: the setup step once the tree was read with no remedy, after having carried one.
const MADE: Walk = [
    'machines',
    'Machines on This Mac',
    STEP[2],
    "Set up: Spwn runs machines of its own in this account. This Mac's machines are listed under Machines.",
    'ok',
    ['ok', 'Set up'],
    STEP[6],
];

/** The walk with the setup step before its last, missing or made (QA-FIX-8 ruling); none leaves it as it is. */
export function walkOf(walk: readonly Walk[], machines: Guided['machines']): readonly Walk[] {
    if (machines === undefined) {
        return walk;
    }
    return [...walk.slice(0, -1), machines === 'made' ? MADE : STEP, ...walk.slice(-1)];
}

// value: the remedy a group of the machines' tree carries whose call is the window's own `OWN`, none otherwise.
function remedyOf(tree: Navigation<Space>): Action | undefined {
    return tree.machine
        .map((group) => group.unread?.remedy)
        .find((remedy) => remedy?.kind === 'call' && remedy.call === OWN);
}

/**
 * The setup step of a home with no marker, as the window holds it: learnt from the tree the window already reads,
 * never from a probe of its own, `changed` told each time what it draws changes (QA-FIX-8 ruling).
 */
export class SetUp {
    readonly #changed: () => void;
    #remedy: Action | undefined;
    #carried = false;

    constructor(changed: () => void) {
        this.#changed = changed;
    }

    // invariant: the step is the engine's remedy while the tree carries it, and is made once a tree is read with none
    // invariant: after one carried it; a tree that never carried one leaves no step.
    tree(read: Navigation<Space>): void {
        const before = JSON.stringify(this.machines());
        this.#remedy = remedyOf(read);
        this.#carried ||= this.#remedy !== undefined;
        if (JSON.stringify(this.machines()) !== before) {
            this.#changed();
        }
    }

    machines(): Guided['machines'] {
        if (this.#remedy !== undefined) {
            return { remedy: this.#remedy };
        }
        return this.#carried ? 'made' : undefined;
    }
}
