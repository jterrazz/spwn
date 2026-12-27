import type { Hearing } from '../../../kernel/call/hearing.ts';
import type { Value } from '../../../kernel/secret/value.ts';
import type { Command } from './local.ts';

// value: the input of a program that is heard and held: one empty line, then nothing more until its end, which this Mac
// gives it the moment the engine is gone, since the engine alone holds the other side.
const holding = { first: new TextEncoder().encode('\n'), next: () => new Uint8Array() };

// value: what a command reads: what it was handed, an input held open for one that is held, or nothing.
export function feedingOf(
    overheard: Hearing | undefined,
    input: undefined | Value,
): Pick<Command, 'input' | 'talk'> {
    if (input !== undefined) {
        return { input };
    }
    return overheard?.holds === true ? { talk: holding } : {};
}
