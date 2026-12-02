import type { Asked, Cell, Pick } from '@spwn/core/extension/display';

import { dotted, marked } from '../../../../src/infrastructure/outbound/demo/cells.ts';

// value: the scope that holds every machine, and the machines a scope of the demo picks one of, in the tree's order.
export const EVERY = 'all';
const MACHINES = ['This Mac', 'linux-dev', 'macos-dev', 'Mac mini', 'demo'] as const;

/** The machine a page is asked to show alone, or every machine. */
export function scoped(asked: Asked): string {
    return MACHINES.some((name) => name === asked.scope) ? (asked.scope ?? EVERY) : EVERY;
}

/** The scope of a page over every machine, the one picked marked. */
export function scope(picked: string): Pick {
    return {
        options: [
            { id: EVERY, label: 'All machines' },
            ...MACHINES.map((name) => ({ id: name, label: name })),
        ],
        picked,
    };
}

/** Whether what is on a machine is shown under the scope picked. */
export function shows(on: string, picked: string): boolean {
    return picked === EVERY || on === picked;
}

// value: how the demo draws a machine in a row: a Mac by its mark, a machine by its colour.
const COLOURS: Readonly<Record<string, string>> = {
    demo: 'teal',
    'linux-dev': 'blue',
    'macos-dev': 'purple',
};

/** A machine as a cell of a row. */
export function machine(name: string): Cell {
    const colour = COLOURS[name];
    return colour === undefined ? marked('mac', name) : dotted(colour, name);
}

/** An amount said with its noun, one or many. */
export function counted(amount: number, one: string, many: string): string {
    return `${amount} ${amount === 1 ? one : many}`;
}
