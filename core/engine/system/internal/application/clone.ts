import { createHash } from 'node:crypto';
import { dirname, normalize } from 'node:path';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed } from '../../contract/errors.ts';
import type { Entry, Judge, Standing, Clone as Typed } from '../../contract/git.ts';
import type { Ran, Runner } from '../../contract/local.ts';
import { entriesOf, kinds, treeOf, whole } from '../domain/objects.ts';
import { trimmed } from '../domain/spaces.ts';

// value: the three verbs the typed program of a clone runs, and no other: none of them reaches an address, writes, or
// runs a filter the clone's own configuration names; `status` is none of them, since it runs those filters and may
// rewrite the index, and `ls-tree` is none, since every object is read by `cat-file` as its bytes and checked here.
export const verbs = ['rev-parse', 'cat-file', 'config'] as const;

type Verb = (typeof verbs)[number];

// invariant: every run of git in a clone carries these words first and this environment whole: no system or global
// file of the owner is read, no hook, no monitor of the files and no file of attributes of his home runs, no protocol
// at all is spoken, so an object the clone lacks is never fetched, no lock is taken that would write in it, and no
// replacement `git replace` keeps is read in place of the object a commit names.
const guarded = [
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'core.attributesFile=/dev/null',
    '-c',
    'core.fsmonitor=false',
    '-c',
    'protocol.allow=never',
    '--no-optional-locks',
] as const;
const sealed = [
    'GIT_CONFIG_NOSYSTEM=1',
    'GIT_CONFIG_GLOBAL=/dev/null',
    'GIT_TERMINAL_PROMPT=0',
    'GIT_ASKPASS=/usr/bin/false',
    'SSH_ASKPASS=/usr/bin/false',
    'GIT_NO_LAZY_FETCH=1',
    'GIT_OPTIONAL_LOCKS=0',
    'GIT_NO_REPLACE_OBJECTS=1',
] as const;

// value: the most bytes a run of git in a clone says, one object whole.
const most = 16 * 1_048_576;

export const errNoClone = new Error(
    'a clone is a work tree an absolute path names, whose .git is a folder',
);
export const errForeign = new Error(
    'a clone, its .git, its objects, its HEAD and its config are its user’s alone: no link, written by no one else, and no store of another borrowed',
);
export const errForged = new Error('an object of the clone is not the one its name says');

const encoder = new TextEncoder();

// value: a path an absolute path names at its shortest, `/` alone refused.
function absolute(path: string): boolean {
    return path.startsWith('/') && path !== '/' && normalize(path) === path && !path.endsWith('/');
}

function under(path: string, folder: string): boolean {
    const above = folder.endsWith('/') ? folder : `${folder}/`;
    return path === folder || path.startsWith(above);
}

// value: whether a mode lets its group or others write: the bit of 2 in either of its two last octal digits.
function shared(mode: number): boolean {
    return Math.floor(mode / 0o10) % 0o4 >= 0o2 || mode % 0o4 >= 0o2;
}

// invariant: a folder or a file of a clone is the engine's user's, of its kind, never a link, and no one else may
// write it; one missing, or of the other kind, is no clone.
function owned(stand: Standing | undefined, uid: number, kind: 'file' | 'folder'): void {
    if (stand === undefined || (stand.kind !== kind && stand.kind !== 'link')) {
        throw errNoClone;
    }
    if (stand.kind !== kind || stand.uid !== uid || shared(stand.mode)) {
        throw errForeign;
    }
}

// value: the name an object's bytes give it: the sum, by the algorithm its length says, of its kind, its size and its
// bytes.
function nameOf(kind: string, bytes: Uint8Array, length: number): string {
    return createHash(length === 64 ? 'sha256' : 'sha1')
        .update(encoder.encode(`${kind} ${String(bytes.length)}\0`))
        .update(bytes)
        .digest('hex');
}

// value: git run in a clone the owner keeps, found on `path` alone, with `home` as its home and nothing else of the
// process: before each run the clone is judged, and git never climbs above it to find a repository.
export class Clone implements Typed {
    readonly #home: string;
    readonly #judge: Judge;
    readonly #path: string;
    readonly #runner: Runner;

    constructor(runner: Runner, path: string, home: string, judge: Judge) {
        this.#home = home;
        this.#judge = judge;
        this.#path = path;
        this.#runner = runner;
    }

    async head(context: Context, clone: string): Promise<string> {
        const ran = await this.#run(
            context,
            clone,
            'rev-parse',
            '--verify',
            '--end-of-options',
            'HEAD^{commit}',
        );
        const said = trimmed(ran.output);
        if (!whole.test(said)) {
            throw failed.of(`git named no commit: ${said}`);
        }
        return said;
    }

    async origin(context: Context, clone: string): Promise<string> {
        const ran = await this.#run(
            context,
            clone,
            'config',
            '--no-includes',
            '--get',
            'remote.origin.url',
        );
        return trimmed(ran.output);
    }

    // invariant: a commit's tree is read from the commit down, one tree at a time, each object by its own name and
    // checked against it, so no entry is answered that the commit's name does not seal; a commit that names no tree is
    // refused.
    async entries(context: Context, clone: string, at: string): Promise<readonly Entry[]> {
        const tree = treeOf(await this.#object(context, clone, 'commit', at), at.length);
        if (tree === '') {
            throw failed.of(`git holds a commit that names no tree: ${at}`);
        }
        return await this.#tree(context, clone, tree, '');
    }

    async blob(context: Context, clone: string, object: string): Promise<Uint8Array> {
        return await this.#object(context, clone, 'blob', object);
    }

    async #tree(
        context: Context,
        clone: string,
        tree: string,
        below: string,
    ): Promise<readonly Entry[]> {
        const bytes = await this.#object(context, clone, 'tree', tree);
        const entries: Entry[] = [];
        for (const { mode, name, object } of entriesOf(bytes, tree.length / 2)) {
            const path = below === '' ? name : `${below}/${name}`;
            const type = kinds.get(mode) ?? 'blob';
            if (type === 'tree') {
                entries.push(...(await this.#tree(context, clone, object, path)));
            } else {
                entries.push({ mode, object, path, type });
            }
        }
        return entries;
    }

    // invariant: an object is answered only as the bytes whose sum, by the algorithm its name's length says, with its
    // kind and its size, is its name; anything else in the store under that name is errForged, never answered.
    async #object(
        context: Context,
        clone: string,
        kind: 'blob' | 'commit' | 'tree',
        name: string,
    ): Promise<Uint8Array> {
        if (!whole.test(name)) {
            throw failed.of(`an object is named by its whole hash: ${name}`);
        }
        const { bytes } = await this.#run(context, clone, 'cat-file', kind, name);
        if (bytes === undefined || nameOf(kind, bytes, name.length) !== name) {
            throw errForged;
        }
        return bytes;
    }

    // invariant: a clone is judged before git runs in it: an absolute path at its shortest, under no folder of the
    // program by its words or by its real path, every link above it followed, whose folder, `.git` and `objects` are
    // folders and whose `HEAD` and `config` are files of the engine's user that no one else writes and no link, and
    // which borrows no other store by `objects/info/alternates` or `commondir`; anything else is refused and git never
    // runs.
    async #judged(clone: string): Promise<void> {
        if (!absolute(clone)) {
            throw errNoClone;
        }
        const paths = [clone, (await this.#judge.real(clone)) ?? clone];
        for (const folder of this.#judge.refused) {
            const folders = [folder, (await this.#judge.real(folder)) ?? folder];
            if (paths.some((path) => folders.some((one) => under(path, one)))) {
                throw errNoClone;
            }
        }
        const git = `${clone}/.git`;
        owned(await this.#judge.stand(clone), this.#judge.uid, 'folder');
        owned(await this.#judge.stand(git), this.#judge.uid, 'folder');
        owned(await this.#judge.stand(`${git}/objects`), this.#judge.uid, 'folder');
        owned(await this.#judge.stand(`${git}/HEAD`), this.#judge.uid, 'file');
        owned(await this.#judge.stand(`${git}/config`), this.#judge.uid, 'file');
        for (const borrowing of [`${git}/objects/info/alternates`, `${git}/commondir`]) {
            if ((await this.#judge.stand(borrowing)) !== undefined) {
                throw errForeign;
            }
        }
    }

    // invariant: git runs in the clone by an explicit `.git` and work tree, and never climbs above the clone's folder to
    // find a repository; it runs one of the three verbs, `cat-file` answering its bytes, and a run that ended on a
    // failure is a failure carrying what git said.
    async #run(
        context: Context,
        clone: string,
        verb: Verb,
        ...words: readonly string[]
    ): Promise<Ran> {
        if (!verbs.includes(verb)) {
            throw failed.of(`git ${verb} is no verb of a clone`);
        }
        await this.#judged(clone);
        const ran: Ran = await this.#runner.run(context, {
            args: [
                ...guarded,
                `--git-dir=${clone}/.git`,
                `--work-tree=${clone}`,
                '-C',
                clone,
                verb,
                ...words,
            ],
            ...(verb === 'cat-file' ? { bytes: true } : {}),
            env: [
                ...sealed,
                `PATH=${this.#path}`,
                `HOME=${this.#home}`,
                `GIT_CEILING_DIRECTORIES=${dirname(clone)}`,
            ],
            most,
            program: 'git',
        });
        if (ran.exit !== 0) {
            throw failed.of(trimmed(`git ${verb}: ${ran.errors} ${ran.output}`));
        }
        return ran;
    }
}
