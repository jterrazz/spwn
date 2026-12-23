import type { Step } from '../../../../../kernel/step/step.ts';

// value: how this computer runs a step: its words, and its input on the standard input, closed when it has none.
export function wordsOf(step: readonly string[] | Step): string[] {
    return 'run' in step ? step.run() : [...step];
}

export function stdinOf(step: readonly string[] | Step): { readonly stdin: 'ignore' | Uint8Array } {
    const input = 'run' in step ? step.input()?.reveal() : undefined;
    return { stdin: input ?? 'ignore' };
}
