import type { Follow, Read } from '../../../../application/fleet/read.ts';
import type { Link } from '../watched.ts';

// value: the acts that can change who is signed in on a machine, or whether it can be asked.
export const SIGNS: ReadonlySet<string> = new Set([
    'accounts.sign-in',
    'machinefile.apply',
    'machines.restart',
    'machines.start',
    'machines.stop',
    'needs.fix',
]);

// invariant: while a value is read again its last answer stays, as old as it is. A failure replaces it. An answer to one
// invariant: reader is drawn by every other that had its own: at once when it is a value, else what they had, as old.
export function keeping<T>(follow: Follow<T>): Follow<T> {
    let last: Read<T> | undefined;
    const answered = new Set<(read: Read<T>) => void>();
    return (heard) => {
        let mine: Read<T> | undefined;
        let over = false;
        const other = (read: Read<T>): void => {
            if (read.kind === 'read') {
                mine = read;
                heard(read);
            } else if (mine?.kind === 'read') {
                heard({ ...mine, kept: true });
            }
        };
        const stop = follow((read) => {
            const kept = read.kind === 'waiting' ? last : undefined;
            last = kept ?? read;
            heard(kept?.kind === 'read' ? { ...kept, kept: true } : read);
            if (read.kind === 'waiting') {
                return;
            }
            mine = read;
            answered.delete(other);
            for (const each of answered) {
                each(read);
            }
            if (!over) {
                answered.add(other);
            }
        });
        return () => {
            over = true;
            answered.delete(other);
            stop();
        };
    };
}

// invariant: what an act may have changed is asked again once it was answered: every act, or those named in `by`.
export function renewed<T>(link: Link, follow: Follow<T>, by?: ReadonlySet<string>): Follow<T> {
    return (heard) => {
        let stop = follow(heard);
        const off = link.acts?.heard((name) => {
            if (by !== undefined && name !== undefined && !by.has(name)) {
                return;
            }
            stop();
            stop = follow(heard);
        });
        return () => {
            off?.();
            stop();
        };
    };
}
