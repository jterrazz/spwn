import { foreignOf, isUnder } from '@spwn/core/engine/system';
import type { Judge, Local, Standing } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { errNoFile, errNoFolder, ForeignError } from '@spwn/primitives/library';
import type { Folder, Folders } from '@spwn/primitives/library';
import { dirname, isAbsolute, join, normalize } from 'node:path';

import { visiting } from './shelved.ts';

// value: what the folders the owner opens are judged and read with: the files below one, through the one door; the
// judge of what stands at a path, none refusing every folder; his home; and the folders of the data of this program and
// of each of its channels, none of which is ever a source.
export type Opening = {
    readonly channels?: readonly string[] | undefined;
    readonly data: string;
    readonly home: string;
    readonly judged?: Judge | undefined;
    readonly visited: Local['visited'];
};

// value: the owner's digit of a folder they can read and enter, whether they can write in it or not, and of a file they
// can read.
const OWNER_READS: Readonly<Record<'file' | 'folder', ReadonlySet<number>>> = {
    file: new Set([4, 5, 6, 7]),
    folder: new Set([5, 7]),
};

// value: the words of the system for what stands at a path and is kept closed.
const KEPT: ReadonlySet<string> = new Set(['EACCES', 'EPERM']);

function clean(path: string): string {
    const normal = normalize(path);
    return normal.length > 1 && normal.endsWith('/') ? normal.slice(0, -1) : normal;
}

// value: a path as a line of a shell takes it.
function spelled(path: string): string {
    return /^[\w./@%+=:,-]+$/u.test(path) ? path : `'${path.replaceAll("'", String.raw`'\''`)}'`;
}

// invariant: the disk itself, the home itself, and the data of Spwn or a folder that holds it are never opened, by the
// words of a path or by its real path. A program with no folder of data opens none.
function closing({ channels = [], data, home }: Opening, judge: Judge) {
    const own = [data, ...channels].filter((one) => one !== '');
    const real = async (one: string): Promise<readonly string[]> => {
        const found = await judge.real(one);
        return [clean(one), found ?? clean(one)];
    };
    return async (path: string): Promise<void> => {
        const asked = await real(path);
        const homes = home === '' ? [] : await real(home);
        if (asked.includes('/') || homes.some((one) => asked.includes(one))) {
            throw new ForeignError(`${path} is the root of the disk or your home itself`, 'closed');
        }
        const kept = await Promise.all(own.map(real));
        const meets = asked.some((one) =>
            kept.flat().some((each) => isUnder(one, each) || isUnder(each, one)),
        );
        if (data === '' || meets) {
            throw new ForeignError(`${path} holds the data of Spwn, or lies in it`, 'closed');
        }
    };
}

// invariant: what stands at a path of a folder is its owner's alone, or it is refused in words that name it, with the
// one line that sets it right when only its rights are wrong. What is not there is passed, for the door to say.
function judging(judge: Judge, root: string) {
    return async (path: string, kinds: readonly string[]): Promise<void> => {
        const stand = await judge.stand(path);
        if (stand === undefined || !kinds.includes(stand.kind)) {
            return;
        }
        const foreign = foreignOf(stand, judge.uid);
        const what = stand.kind === 'folder' ? 'folder' : 'part';
        if (foreign === 'link') {
            throw new ForeignError(`${path} is a link`, 'link');
        }
        if (foreign === 'other') {
            throw new ForeignError(`${path} belongs to another user`, what);
        }
        if (foreign === 'shared') {
            const line = `chmod -R go-w ${spelled(root)}`;
            throw new ForeignError(`others can write ${path}: run \`${line}\``, what);
        }
    };
}

// value: every path on the way to a name below a folder, the folder first and the name left out.
function wayTo(root: string, name: string): readonly string[] {
    const parts = dirname(name)
        .split('/')
        .filter((part) => part !== '.' && part !== '');
    return [root, ...parts.map((_part, at) => join(root, ...parts.slice(0, at + 1)))];
}

const isReadable = ({ kind, mode }: Standing): boolean =>
    OWNER_READS[kind === 'folder' ? 'folder' : 'file'].has(Math.floor(mode / 0o100) % 8);

// invariant: what is there and that the system keeps closed is never said gone: the rights of the first path on the way
// that closes it are said, and otherwise macOS, whose own permission the owner gives.
async function shut(judge: Judge, path: string, way: readonly string[] = [path]): Promise<Error> {
    for (const one of way) {
        const stand = await judge.stand(one);
        if (stand !== undefined && !isReadable(stand)) {
            return new Error(`your own rights do not let you read ${one}`);
        }
    }
    return new Error(`macOS does not let Spwn read ${path}`);
}

// value: why a path leads nowhere: the folder that is there is kept closed, or the one it lies in is, or none is there.
async function absent(judge: Judge, path: string): Promise<Error> {
    const stand = await judge.stand(path);
    if (stand?.kind === 'folder') {
        return await shut(judge, path);
    }
    const above = dirname(path);
    const over = stand === undefined && above !== path ? await judge.stand(above) : undefined;
    return over?.kind === 'folder' && !isReadable(over) ? await shut(judge, above) : errNoFolder;
}

// invariant: the path of a folder he opened leads to that folder and nowhere else, at each read and before a write.
async function unmoved(judge: Judge, path: string): Promise<void> {
    const now = await judge.real(path);
    if (now === undefined) {
        throw await absent(judge, path);
    }
    if (now !== path) {
        throw new ForeignError(`${path} now leads to ${now}`, 'moved');
    }
}

// value: a failure met reading the last path of a way: what keeps it closed when the system does, else as it is.
async function keptClosed(judge: Judge, error: unknown, way: readonly string[]): Promise<unknown> {
    const isKept = KEPT.has(held(error)?.said() ?? '');
    return isKept ? await shut(judge, way.at(-1) ?? '', way) : error;
}

// invariant: every folder on the way to a name, then the name itself, is judged at each read, and before a write, so a
// right given or a link laid since the folder was opened is seen by the next one.
function judgedOn(judge: Judge, root: string, files: Folder): Folder {
    const judged = judging(judge, root);
    const allowed = async (name: string, kinds: readonly string[]): Promise<void> => {
        await unmoved(judge, root);
        for (const path of wayTo(root, name)) {
            await judged(path, ['folder', 'link']);
        }
        await judged(join(root, name), kinds);
    };
    const read = async <Value>(name: string, use: () => Promise<Value>): Promise<Value> => {
        try {
            return await use();
        } catch (error) {
            throw await keptClosed(judge, error, [...wayTo(root, name), join(root, name)]);
        }
    };
    return {
        create: async (context, name, data) => {
            await allowed(name, ['link']);
            await files.create(context, name, data);
        },
        createEntry: async (context, entry) => {
            await allowed(entry.folder, ['link']);
            await files.createEntry(context, entry);
        },
        list: async (context: Context, folder) => {
            await allowed(folder, ['folder', 'link']);
            return await read(folder, async () => await files.list(context, folder));
        },
        read: async (context, name, most) => {
            await allowed(name, ['file', 'link']);
            return await read(name, async () => await files.read(context, name, most));
        },
        replace: async (context, name, text) => {
            await allowed(name, ['file', 'link']);
            await files.replace(context, name, text);
        },
        writable: writableIn(judge, root),
        written: async (_context, name) => {
            const stand = await judge.stand(join(root, name));
            if (stand === undefined) {
                throw errNoFile;
            }
            return new Date(stand.mtime).toISOString();
        },
    };
}

// value: whether the owner's own rights let him write a file below a folder, and trade names in the folder it is in.
export function writableIn(judge: Judge, root: string): NonNullable<Folder['writable']> {
    const lets = async (path: string): Promise<boolean> => {
        const stand = await judge.stand(path);
        return stand !== undefined && Math.floor(stand.mode / 0o200) % 2 === 1;
    };
    return async (_context, name) =>
        (await lets(join(root, dirname(name)))) && (await lets(join(root, name)));
}

async function unjudged(path: string): Promise<never> {
    return await Promise.reject(new ForeignError(`${path} cannot be judged here`));
}

// invariant: a folder the owner opens is read where it lies, through the one door, and no program is started to read
// it: not git, though it may hold a repository. One is refused when it is a link, another user's or written by others,
// and when its path leads anywhere else than when it was opened. Nothing holds it between two reads, so its disk may be
// ejected and come back.
export function foldersFor(given: Opening): Folders {
    const { judged: judge } = given;
    if (judge === undefined) {
        return { open: unjudged, real: unjudged };
    }
    const closed = closing(given, judge);
    const real = async (path: string): Promise<string> => {
        const at = clean(path);
        const stand = await judge.stand(at);
        if (!isAbsolute(at)) {
            throw errNoFolder;
        }
        if (stand === undefined) {
            throw await absent(judge, at);
        }
        if (stand.kind !== 'folder') {
            const leads = stand.kind === 'link' ? await judge.real(at) : undefined;
            throw new ForeignError(
                leads === undefined
                    ? `${at} is no folder`
                    : `${at} is a link: open the folder it leads to, ${leads}`,
                'moved',
            );
        }
        await closed(at);
        const found = await judge.real(at);
        if (found === undefined) {
            throw await absent(judge, at);
        }
        return found;
    };
    return {
        open: async (path) => {
            await real(path);
            await unmoved(judge, path);
            await judging(judge, path)(path, ['folder']);
            try {
                return judgedOn(judge, path, await visiting(given.visited, path));
            } catch (error) {
                throw await keptClosed(judge, error, [path]);
            }
        },
        real,
    };
}
