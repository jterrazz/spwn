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

/** Why a tree is not read: no engine answers, never the system's words of a socket not found (N7); or why. */
export function unreadTree(told: Told): string {
    return told.kind === 'absent' ? 'no engine answers' : why(told, 'a tree');
}
