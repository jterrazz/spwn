import { dirname, normalize } from 'node:path';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed } from '../../contract/errors.ts';
import type { Entry, Judge, Standing, Clone as Typed } from '../../contract/git.ts';
import type { Ran, Runner, Talk } from '../../contract/local.ts';
import { whole } from '../domain/objects.ts';
import { trimmed } from '../domain/spaces.ts';
import { Blobs } from './blobs.ts';
import { Descent, errForged, nameOf, stepsOf } from './descent.ts';
import { standsAt } from './headed.ts';

// value: the three verbs the typed program of a clone runs, and no other: none of them reaches an address, writes, or
// runs a filter the clone's own configuration names; `status` is none of them, since it runs those filters and may
// rewrite the index, and `ls-tree` is none, since every object is read by `cat-file` as its bytes and checked here.
export const verbs = ['rev-parse', 'cat-file', 'config'] as const;

// value: the keys of the clone's own configuration its origin is read with: the origin's address, and the switch that
// would have git read `config.worktree` beside it.
const configured = String.raw`^(remote\.origin\.url|extensions\.worktreeconfig)$`;

// value: the words git reads as a false switch; any other value of a switch, none included, turns it on.
const off = new Set(['false', 'no', 'off', '0']);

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

// value: the most trees kept, a clone's or another's: past it, all are let go and read again.
const trees = 16;

// value: the most bytes a run of git in a clone says, one object whole.
const most = 16 * 1_048_576;

export const errNoClone = new Error(
    'a clone is a work tree an absolute path names, whose .git is a folder',
);
export const errForeign = new Error(
    'a clone, its .git, its objects, its HEAD and its config are its user’s alone: no link, written by no one else, and no store of another borrowed',
);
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

// invariant: a file a clone may lack, which git reads when it stands there, is judged as one it holds when it does.
function ownedIfAny(stand: Standing | undefined, uid: number): void {
    if (stand !== undefined) {
        owned(stand, uid, 'file');
    }
}

// value: git run in a clone the owner keeps, found on `path` alone, with `home` as its home and nothing else of the
// process: before each run the clone is judged, and git never climbs above it to find a repository.
export class Clone implements Typed {
    readonly #blobs = new Map<string, Blobs>();
    readonly #entries = new Map<string, readonly Entry[]>();
    readonly #heads = new Map<string, { readonly commit: string; readonly stands: string }>();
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

    // invariant: the commit of a HEAD is asked of git once, and again as soon as the files that say it changed, which are
    // read before git runs, so a commit made meanwhile is asked again; the clone is judged as before a run each time.
    async head(context: Context, clone: string): Promise<string> {
        await this.#judged(clone);
        const stands = await standsAt(this.#judge, `${clone}/.git`);
        const kept = this.#heads.get(clone);
        if (kept !== undefined && kept.stands === stands) {
            return kept.commit;
        }
        const ran = await this.#run(context, clone, [
            'rev-parse',
            '--verify',
            '--end-of-options',
            'HEAD^{commit}',
        ]);
        const said = trimmed(ran.output);
        if (!whole.test(said)) {
            throw failed.of(`git named no commit: ${said}`);
        }
        if (said !== kept?.commit) {
            this.#entries.clear();
        }
        if (stands !== undefined) {
            this.#heads.set(clone, { commit: said, stands });
        }
        return said;
    }

    // invariant: the origin is read from the clone's own configuration file alone, never a file it includes nor one of
    // its work tree; a clone whose configuration turns `extensions.worktreeConfig` on, so that every run of git in it
    // would read `config.worktree` too, is refused as another's.
    async origin(context: Context, clone: string): Promise<string> {
        const ran = await this.#run(context, clone, [
            'config',
            '--local',
            '--no-includes',
            '--get-regexp',
            configured,
        ]);
        let origin = '';
        for (const line of ran.output.split('\n')) {
            const cut = line.indexOf(' ');
            const [key, value] =
                cut === -1 ? [line, ''] : [line.slice(0, cut), line.slice(cut + 1)];
            if (key === 'extensions.worktreeconfig' && !off.has(value.trim().toLowerCase())) {
                throw errForeign;
            }
            if (key === 'remote.origin.url') {
                origin = value;
            }
        }
        return trimmed(origin);
    }

    // invariant: a commit's tree is read below a folder, from the commit down, in one run of `git cat-file --batch`
    // talked with, each object by its own name and checked against it, so no entry is answered that the commit's name
    // does not seal and no tree beside the folder is read; a commit that names no tree is refused. The entries read
    // are kept until a HEAD is seen to move, since a commit's name seals them, and the clone is judged before each answer.
    async entries(
        context: Context,
        clone: string,
        at: string,
        folder: string,
    ): Promise<readonly Entry[]> {
        if (!whole.test(at)) {
            throw failed.of(`an object is named by its whole hash: ${at}`);
        }
        const descent = new Descent(at, stepsOf(folder));
        const named = [clone, at, folder].join('\0');
        const kept = this.#entries.get(named);
        if (kept !== undefined) {
            await this.#judged(clone);
            return kept;
        }
        await this.#run(context, clone, ['cat-file', '--batch'], descent.talk());
        const entries = descent.entries();
        if (this.#entries.size >= trees) {
            this.#entries.clear();
        }
        this.#entries.set(named, entries);
        return entries;
    }

    // invariant: an object is answered only as the bytes whose sum, by the algorithm its name's length says, with its
    // kind and its size, is its name; anything else in the store under that name is errForged, never answered. One this
    // clone already gave is answered from what was kept of it, the clone judged as before a run, and git is not run.
    async blob(context: Context, clone: string, object: string): Promise<Uint8Array> {
        if (!whole.test(object)) {
            throw failed.of(`an object is named by its whole hash: ${object}`);
        }
        const blobs = this.#blobs.get(clone) ?? new Blobs();
        const kept = blobs.of(object);
        if (kept !== undefined) {
            await this.#judged(clone);
            return kept;
        }
        const { bytes } = await this.#run(context, clone, ['cat-file', 'blob', object]);
        if (bytes === undefined || nameOf('blob', bytes, object.length) !== object) {
            throw errForged;
        }
        blobs.keep(object, bytes);
        this.#blobs.set(clone, blobs);
        return bytes;
    }

    // invariant: a clone is judged before git runs in it: an absolute path at its shortest, under no folder of the
    // program by its words or by its real path, every link above it followed, whose folder, `.git`, `objects`, `refs`
    // and `refs/heads` are folders and whose `HEAD` and `config` are files, and `packed-refs` and `config.worktree`
    // files when they stand, each of the engine's user, written by no one else and no link, and which borrows no other
    // store by `objects/info/alternates` or `commondir`; anything else is refused and git never runs.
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
        for (const folder of ['objects', 'refs', 'refs/heads']) {
            owned(await this.#judge.stand(`${git}/${folder}`), this.#judge.uid, 'folder');
        }
        owned(await this.#judge.stand(`${git}/HEAD`), this.#judge.uid, 'file');
        owned(await this.#judge.stand(`${git}/config`), this.#judge.uid, 'file');
        ownedIfAny(await this.#judge.stand(`${git}/packed-refs`), this.#judge.uid);
        ownedIfAny(await this.#judge.stand(`${git}/config.worktree`), this.#judge.uid);
        for (const borrowing of [`${git}/objects/info/alternates`, `${git}/commondir`]) {
            if ((await this.#judge.stand(borrowing)) !== undefined) {
                throw errForeign;
            }
        }
    }

    // invariant: git runs in the clone by an explicit `.git` and work tree, and never climbs above the clone's folder to
    // find a repository; it runs one of the three verbs, `cat-file` answering its bytes unless it is talked with, and a
    // run that ended on a failure is a failure carrying what git said.
    async #run(
        context: Context,
        clone: string,
        [verb, ...words]: readonly [Verb, ...string[]],
        talk?: Talk,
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
            ...(talk === undefined ? {} : { talk }),
            ...(verb === 'cat-file' && talk === undefined ? { bytes: true } : {}),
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
