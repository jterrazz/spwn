import type { Follow, Read } from '../../../../application/fleet/read.ts';

// invariant: one answer newer than this call, or why there is none, and nothing after it: what it decides is decided
// invariant: once. What it returns gives it up before then.
export function fresh<T>(follow: Follow<T>, then: (read: Read<T>) => void): () => void {
    let over = false;
    const following: { stop?: () => void } = {};
    const end = (): void => {
        over = true;
        following.stop?.();
    };
    following.stop = follow((read) => {
        if (over || read.kind === 'waiting' || (read.kind === 'read' && read.kept)) {
            return;
        }
        end();
        then(read);
    });
    if (over) {
        following.stop();
    }
    return end;
}
