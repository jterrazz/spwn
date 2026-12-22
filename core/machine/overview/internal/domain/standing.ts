import type { Overview } from '../../contract/overview.ts';
import { passing } from '../../contract/rows.ts';

// value: where a machine stands for its owner: `needs`, something waits on them, a need or a check that differs;
// `stopped`, on purpose, so nothing is read of it; `unread`, the machine could not be asked, or a check its file
// expects has no current observation; `fine`, every expected check passes; `quiet`, nothing is expected of it.
export type Standing = 'fine' | 'needs' | 'quiet' | 'stopped' | 'unread';

export type Stood = {
    readonly standing: Standing;
    readonly things: number;
    readonly says?: string;
};

// invariant: the one place that says what counts as not read. The row of a machine, its page, the head and the tiles of
// every machine draw from it alone, so they never disagree.
export function standingOf(answer: Overview | undefined): Stood {
    if (answer === undefined) {
        return { standing: 'unread', things: 0 };
    }
    const { needs, stopped, verdict } = answer;
    if (needs.length > 0) {
        return { standing: 'needs', things: needs.length };
    }
    if (stopped === true) {
        return { standing: 'stopped', things: 0, says: 'not read while stopped' };
    }
    if (verdict === undefined) {
        return { standing: 'quiet', things: 0 };
    }
    if (verdict.differ > 0) {
        return { standing: 'needs', things: verdict.differ, says: verdict.says };
    }
    return passing(verdict)
        ? { standing: 'fine', things: 0 }
        : { standing: 'unread', things: 0, says: verdict.says };
}
