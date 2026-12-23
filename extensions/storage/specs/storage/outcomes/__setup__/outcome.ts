import type { Machine } from '@spwn/core/engine/extensiontest';

// value: what a command of storage must say: how it ended by name, on which machine, its words and its streams.
export type Outcome = {
    readonly outcome: string;
    readonly on: Machine;
    readonly args: readonly string[];
    readonly said: readonly [number, string, string];
};

// invariant: an outcome is named by the call and how it ended: done when it answered, `confirmation.needed` for any
// word asked, and the code of its refusal otherwise.
export function outcome(
    on: Machine,
    words: readonly string[],
    said: readonly [number, string, string],
): Outcome {
    const [verb = ''] = words;
    return { args: ['storage', ...words], on, outcome: `storage.${verb} ${ended(said)}`, said };
}

function ended(said: readonly [number, string, string]): string {
    const [exit, , refused] = said;
    if (exit === 0) {
        return 'done';
    }
    if (refused.startsWith('confirmation.')) {
        return 'confirmation.needed';
    }
    const [code = ''] = refused.split(':');
    return code;
}
