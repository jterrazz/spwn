import { foreignOf, isUnder } from '@spwn/core/engine/system';
import type { Judge, Local } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { errNoFile, errNoFolder, ForeignError } from '@spwn/primitives/library';
import type { Folder, Folders } from '@spwn/primitives/library';
import { dirname, isAbsolute, join, normalize } from 'node:path';

import { visiting } from './shelved.ts';
import type { Twins } from './twin.ts';

// value: what the folders the owner opens are judged and read with: the files below one, through the one door; the
// judge of what stands at a path, none refusing every folder; his home; and the folders of the data of this program and
// of each of its channels, none of which is ever a source; and how a file below one is copied with all it carries.
export type Opening = {
    readonly channels?: readonly string[] | undefined;
    readonly data: string;
    readonly home: string;
    readonly judged?: Judge | undefined;
    readonly twins: (root: string) => Twins;
    readonly visited: Local['visited'];
};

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

// invariant: the path of a folder he opened leads to that folder and nowhere else, at each read and before a write.
async function unmoved(judge: Judge, path: string): Promise<void> {
    const now = await judge.real(path);
    if (now === undefined) {
        throw errNoFolder;
    }
    if (now !== path) {
        throw new ForeignError(`${path} now leads to ${now}`, 'moved');
    }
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
            return await files.list(context, folder);
        },
        read: async (context, name, most) => {
            await allowed(name, ['file', 'link']);
            return await files.read(context, name, most);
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
        if (stand === undefined || !isAbsolute(at)) {
            throw errNoFolder;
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
            throw errNoFolder;
        }
        return found;
    };
    return {
        open: async (path) => {
            await real(path);
            await unmoved(judge, path);
            await judging(judge, path)(path, ['folder']);
            return judgedOn(judge, path, await visiting(given.visited, path, given.twins(path)));
        },
        real,
    };
}
