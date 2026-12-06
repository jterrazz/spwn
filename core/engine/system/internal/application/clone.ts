import { dirname, normalize } from 'node:path';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed } from '../../contract/errors.ts';
import type { Entry, Judge, Standing, Clone as Typed } from '../../contract/git.ts';
import type { Ran, Runner } from '../../contract/local.ts';
import { trimmed } from '../domain/spaces.ts';

// value: the four verbs the typed program of a clone runs, and no other: none of them reaches an address, writes, or
// runs a filter the clone's own configuration names; `status` is none of them, since it runs those filters and may
// rewrite the index.
export const verbs = ['rev-parse', 'cat-file', 'ls-tree', 'config'] as const;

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

const commit = /^[0-9a-f]{40,64}$/u;

// value: the most bytes a run of git in a clone says, a tree's whole listing included.
const most = 16 * 1_048_576;

export const errNoClone = new Error(
    'a clone is a work tree an absolute path names, whose .git is a folder',
);
export const errForeign = new Error(
    'a clone and its .git are folders of the user the engine runs as, no link, and written by no one else',
);
export const errNotText = new Error('an object of the clone is not text');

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

// invariant: a folder of a clone is the engine's user's, a folder, never a link, and no one else may write it.
function owned(stand: Standing | undefined, uid: number): void {
    if (stand === undefined || stand.kind === 'file' || stand.kind === 'other') {
        throw errNoClone;
    }
    if (stand.kind !== 'folder' || stand.uid !== uid || shared(stand.mode)) {
        throw errForeign;
    }
}

// invariant: one line of `ls-tree -r -l -z` is `<mode> <type> <object> <size>\t<path>`, a submodule's size `-`; a size
// that is no number, `BAD` for an object a partial clone lacks, which git 2.50 says without fetching it, is no entry.
function entryOf(line: string): Entry {
    const tab = line.indexOf('\t');
    const [mode = '', type = '', object = '', size = ''] = line.slice(0, tab).split(/ +/u);
    if (tab === -1 || !commit.test(object) || !/^(?:\d+|-)$/u.test(size)) {
        throw failed.of(`git listed no entry: ${line}`);
    }
    return { mode, object, path: line.slice(tab + 1), size: size === '-' ? 0 : Number(size), type };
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
        const said = trimmed(
            await this.#run(
                context,
                clone,
                'rev-parse',
                '--verify',
                '--end-of-options',
                'HEAD^{commit}',
            ),
        );
        if (!commit.test(said)) {
            throw failed.of(`git named no commit: ${said}`);
        }
        return said;
    }

    async origin(context: Context, clone: string): Promise<string> {
        return trimmed(await this.#run(context, clone, 'config', '--get', 'remote.origin.url'));
    }

    async entries(context: Context, clone: string, at: string): Promise<readonly Entry[]> {
        if (!commit.test(at)) {
            throw failed.of(`a commit is named by its whole hash: ${at}`);
        }
        const said = await this.#run(
            context,
            clone,
            'ls-tree',
            '-r',
            '-l',
            '-z',
            '--full-tree',
            at,
        );
        return said
            .split('\0')
            .filter((line) => line !== '')
            .map((line) => entryOf(line));
    }

    // invariant: an object is read whole as the bytes the tree said it holds, or refused: one whose text is not the
    // size its entry says is no text the Library reads.
    async blob(context: Context, clone: string, object: string, size: number): Promise<Uint8Array> {
        if (!commit.test(object)) {
            throw failed.of(`an object is named by its whole hash: ${object}`);
        }
        const bytes = encoder.encode(await this.#run(context, clone, 'cat-file', 'blob', object));
        if (bytes.length !== size) {
            throw errNotText;
        }
        return bytes;
    }

    // invariant: a clone is judged before git runs in it: an absolute path at its shortest, under no folder of the
    // program by its words or by its real path, every link above it followed, whose folder and `.git` are folders of
    // the engine's user that no one else writes and no link; anything else is refused and git never runs.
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
        owned(await this.#judge.stand(clone), this.#judge.uid);
        owned(await this.#judge.stand(`${clone}/.git`), this.#judge.uid);
    }

    // invariant: git runs in the clone by an explicit `.git` and work tree, and never climbs above the clone's folder to
    // find a repository; it runs one of the four verbs, and a run that ended on a failure is a failure carrying what
    // git said.
    async #run(
        context: Context,
        clone: string,
        verb: Verb,
        ...words: readonly string[]
    ): Promise<string> {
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
        return ran.output;
    }
}
