import { FailureError } from '../../../../kernel/failure/failure.ts';

// value: a door that stays shut until its machine or Spwn starts again: waiting changes nothing of why.
export class ShutError extends Error {
    override name = 'ShutError';
}

// value: why a step failed, in the words its cause said, a code of the engine left out.
export function wordsOf(error: unknown): string {
    if (error instanceof FailureError) {
        return error.said() === '' ? error.mode.when : error.said();
    }
    return error instanceof Error ? error.message : String(error);
}
