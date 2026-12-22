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

// invariant: while a value is read again its last answer stays, as old as it is. A failure replaces it.
export function keeping<T>(follow: Follow<T>): Follow<T> {
    let last: Read<T> | undefined;
    return (heard) =>
        follow((read) => {
            const kept = read.kind === 'waiting' ? last : undefined;
            last = kept ?? read;
            heard(kept?.kind === 'read' ? { ...kept, kept: true } : read);
        });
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
