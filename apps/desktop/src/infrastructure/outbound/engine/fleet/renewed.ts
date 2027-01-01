import type { Follow, Read } from '../../../../application/fleet/read.ts';
import type { Link } from '../watched.ts';

// value: the acts that change what can be freed on a disk, and which extensions are on.
export const EASES: ReadonlySet<string> = new Set(['storage.free', 'storage.move']);
export const TURNS: ReadonlySet<string> = new Set([
    'extensions.off',
    'extensions.on',
    'extensions.unset',
    'machinefile.apply',
    'machinefile.follow',
    'machines.start',
    'servers.disable',
    'servers.enable',
    'sources.remove',
    'sources.update',
]);

type Of<T, K> = Extract<Read<T>, { readonly kind: K }>;

// value: an answer drawn while the next one is read, with why that one is late.
const waitingOn = <T>(last: Of<T, 'read'>, read: Of<T, 'waiting'>): Read<T> => ({
    ...last,
    kept: true,
    ...(read.retry === undefined ? {} : { refresh: read }),
});

// value: a reader that had its own answer: how it hears the answer to another, and whether it draws a value.
type Other<T> = { readonly draws: () => boolean; readonly hears: (read: Read<T>) => void };

// invariant: while a value is read again its last answer stays, as old as it is. A failure replaces it, unless another
// invariant: reader still draws it. An answer to one reader is drawn by every other that had its own: at once when it is
// invariant: a value, else what they had, as old.
export function keeping<T>(follow: Follow<T>): Follow<T> {
    let last: Read<T> | undefined;
    const others = new Set<Other<T>>();
    return (heard) => {
        let mine: Read<T> | undefined;
        let over = false;
        const own: Other<T> = {
            draws: () => mine?.kind === 'read',
            hears: (read) => {
                if (read.kind === 'read') {
                    mine = read;
                    heard(read);
                } else if (mine?.kind === 'read') {
                    heard({ ...mine, kept: true });
                }
            },
        };
        const stop = follow((read) => {
            if (read.kind === 'waiting') {
                heard(last?.kind === 'read' ? waitingOn(last, read) : read);
                return;
            }
            others.delete(own);
            if (read.kind === 'read' || ![...others].some((one) => one.draws())) {
                last = read;
            }
            mine = read;
            heard(read);
            for (const one of others) {
                one.hears(read);
            }
            if (!over) {
                others.add(own);
            }
        });
        return () => {
            over = true;
            others.delete(own);
            stop();
        };
    };
}

// invariant: what an act may have changed is asked again once it was answered: every act, or those named in `by`. The
// invariant: last answer stays drawn, as old as it is, until the new one comes.
export function renewed<T>(link: Link, follow: Follow<T>, by?: ReadonlySet<string>): Follow<T> {
    return (heard) => {
        let last: Read<T> | undefined;
        const told = (read: Read<T>): void => {
            if (read.kind === 'waiting' && last?.kind === 'read') {
                heard(waitingOn(last, read));
                return;
            }
            last = read;
            heard(read);
        };
        let stop = follow(told);
        const off = link.acts?.heard((name) => {
            if (by !== undefined && name !== undefined && !by.has(name)) {
                return;
            }
            stop();
            stop = follow(told);
        });
        return () => {
            off?.();
            stop();
        };
    };
}
