import type { Ending } from '../../kernel.ts';

// value: the way a proof's process ends: it throws, its code the cause, so the proof reads what was let go by then.
export const ending: Ending = (code) => {
    throw new Error('the process ended', { cause: code });
};

// value: the code a process would have ended with, read from what `ending` threw.
export function endedWith(thrown: unknown): number | undefined {
    return thrown instanceof Error && typeof thrown.cause === 'number' ? thrown.cause : undefined;
}
