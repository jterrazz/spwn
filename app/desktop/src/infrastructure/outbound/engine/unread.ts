import type { Told } from './watched.ts';

/** Why what was asked of the engine is not read: an answer this desktop cannot read, the engine's refusal, or why not. */
export function why(told: Told, what: string): string {
    switch (told.kind) {
        case 'answer': {
            return `the engine answered ${what} this desktop cannot read`;
        }
        case 'failure': {
            return told.failure.when;
        }
        default: {
            return told.said;
        }
    }
}

/** Why a read has no answer: no engine answers, said the same for a call its end cut, never in socket words (N7). */
export function unreadOf(told: Told, what: string): string {
    return told.kind === 'absent' || (told.kind === 'lost' && told.cut === true)
        ? 'no engine answers'
        : why(told, what);
}

/** Why a tree is not read. */
export const unreadTree = (told: Told): string => unreadOf(told, 'a tree');
