import type { Action, Asks, Cell, Tone } from '@spwn/core/extension/display';

/**
 * A button that makes a call of the program, on a target when it has one, with its arguments and what it asks of
 * the owner first, which is nothing unless it is said.
 */
export function call(
    label: string,
    name: string,
    made: {
        readonly arguments?: Readonly<Record<string, string>>;
        readonly asks?: Asks;
        readonly target?: string;
        readonly waits?: string;
        readonly weight?: Action['weight'];
    } = {},
): Action {
    return {
        asks: made.asks ?? { kind: 'none' },
        call: name,
        kind: 'call',
        label,
        weight: made.weight ?? 'plain',
        ...(made.arguments === undefined ? {} : { arguments: made.arguments }),
        ...(made.target === undefined ? {} : { target: made.target }),
        ...(made.waits === undefined ? {} : { waits: made.waits }),
    };
}

/** A button that opens a page. */
export function opening(label: string, page: string, weight: Action['weight'] = 'plain'): Action {
    return { kind: 'open', label, page, weight };
}

/** Words said beside what matters. */
export function quiet(text: string): Cell {
    return { kind: 'text', quiet: true, text };
}

/** Words that matter. */
export function plain(text: string): Cell {
    return { kind: 'text', quiet: false, text };
}

/** Words under a tone. */
export function badge(tone: Tone, text: string): Cell {
    return { kind: 'badge', text, tone };
}

/** A small button at the end of a row. */
export function pressed(action: Action): Cell {
    return { action, kind: 'action' };
}
