import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import type { Place } from './homes.ts';

// value: a socket another program answers on, which no engine holds the lock of, and its file's identity.
export function listening(socket: string): {
    readonly identity: string;
    readonly stop: () => void;
} {
    mkdirSync(dirname(socket), { mode: 0o700, recursive: true });
    const listener = Bun.listen({
        socket: {
            data: () => undefined,
            open: (one) => {
                one.end();
            },
        },
        unix: socket,
    });
    return {
        identity: identityOf(socket),
        stop: () => {
            listener.stop(true);
        },
    };
}

export function identityOf(path: string): string {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    return stat === undefined ? '' : `${String(stat.dev)}:${String(stat.ino)}`;
}

// value: what a path of a home is, read to the byte: its kind and mode, its time of change, and its content.
type Entry = { readonly changed: number; readonly mode: number; readonly sum: string };

export function inventory(home: string): ReadonlyMap<string, Entry> {
    const all = new Map<string, Entry>();
    const walk = (folder: string): void => {
        for (const name of readdirSync(folder)) {
            const at = join(folder, name);
            const stat = lstatSync(at);
            all.set(relative(home, at), {
                changed: stat.isDirectory() ? 0 : stat.mtimeMs,
                mode: stat.mode,
                sum: stat.isFile()
                    ? createHash('sha256').update(readFileSync(at)).digest('hex')
                    : '',
            });
            if (stat.isDirectory()) {
                walk(at);
            }
        }
    };
    walk(home);
    return all;
}

function same(was: Entry, now: Entry | undefined): boolean {
    return (
        now !== undefined &&
        now.mode === was.mode &&
        now.sum === was.sum &&
        now.changed === was.changed
    );
}

// value: the four folders the engine may write in a home.
const own = [
    '.config/spwn-next',
    '.local/share/spwn-next',
    '.local/state/spwn-next',
    '.cache/spwn-next',
];

export function ownPath(name: string): boolean {
    return own.some((folder) => name === folder || name.startsWith(`${folder}/`));
}

// value: what moved in a home between two inventories: a path taken before that is gone or changed, and a new path
// that `allowed` does not let be made.
export function moved(
    before: ReadonlyMap<string, Entry>,
    after: ReadonlyMap<string, Entry>,
    allowed: (name: string) => boolean = ownPath,
): readonly string[] {
    const found: string[] = [];
    for (const [name, was] of before) {
        if (!same(was, after.get(name))) {
            found.push(`${name}: removed or changed`);
        }
    }
    for (const name of after.keys()) {
        if (!before.has(name) && !allowed(name)) {
            found.push(`${name}: written`);
        }
    }
    return found.toSorted();
}

// value: what a refused engine moved in its home: a new path but the folder of its state, its lock and the folder its
// door is loaded from (`divergences.md`, "The files left"), and a pid written in its lock.
export function left(place: Place, before: ReadonlyMap<string, Entry>): readonly string[] {
    const kept = new Set(
        [place.state, place.lock, join(place.state, 'door')].map((one) =>
            relative(place.home, one),
        ),
    );
    const found = [...moved(before, inventory(place.home), (name) => kept.has(name))];
    if (existsSync(place.lock) && lstatSync(place.lock).isFile()) {
        const raw = readFileSync(place.lock, 'utf8');
        if (raw !== '') {
            found.push(`the refused engine wrote ${JSON.stringify(raw)} in its lock`);
        }
    }
    return found;
}
