import { byBytes } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { failed, noFile } from '../../contract/errors.ts';
import type { Read } from '../../contract/files.ts';
import type { Copies, Locks, Git as Typed } from '../../contract/git.ts';
import type { Ran, Runner } from '../../contract/local.ts';
import { fields, trimmed } from '../domain/spaces.ts';

// invariant: every run of git carries these words first and this environment whole: no system or global file of the
// owner is read, nor the file of attributes his home holds, no hook runs, no protocol but https and ssh is spoken, and
// nothing asks at a terminal or for a password. A server that sent nothing for a minute over https, or answers no sign
// of life for 40 s over ssh, ends the run, so a dead one holds no install.
const guarded = [
    '-c',
    'core.hooksPath=/dev/null',
    '-c',
    'core.attributesFile=/dev/null',
    '-c',
    'protocol.allow=never',
    '-c',
    'protocol.https.allow=always',
    '-c',
    'protocol.ssh.allow=always',
] as const;
const sealed = [
    'GIT_CONFIG_NOSYSTEM=1',
    'GIT_CONFIG_GLOBAL=/dev/null',
    'GIT_ALLOW_PROTOCOL=https:ssh',
    'GIT_TERMINAL_PROMPT=0',
    'GIT_ASKPASS=/usr/bin/false',
    'SSH_ASKPASS=/usr/bin/false',
    'GIT_SSH_COMMAND=ssh -o BatchMode=yes -o ServerAliveInterval=10 -o ServerAliveCountMax=3',
    'GIT_HTTP_LOW_SPEED_LIMIT=1',
    'GIT_HTTP_LOW_SPEED_TIME=60',
] as const;

// invariant: git takes an address as a word, and hands it as a word to the program that speaks https or ssh, so every
// program of this Mac can read it: one that may hold a secret is refused. That is a user part over https, a password over
// ssh, a query and a fragment. The space is the one of ASCII alone: a tab, a new line, a form feed, a return and a space.
const reached =
    /^(?:https:\/\/[^\t\n\f\r /@?#]+\/[^\t\n\f\r ?#]+|ssh:\/\/(?:[\w.-]+@)?[^\t\n\f\r /@?#]+\/[^\t\n\f\r ?#]+|[\w.-]+@[A-Za-z0-9.-]+:[^\t\n\f\r ]+)$/u;
const commit = /^[0-9a-f]{40,64}$/u;

// value: the lock git takes on the index of a copy, by its path in the copy, and the most of it read before it is
// taken away: git writes the whole index into it.
const indexLock = '.git/index.lock';
const lockMost = 2 ** 30;

export const errAddress = new Error(
    'an address git reaches over https or ssh alone, with no user nor password over https, no password over ssh, no query and no fragment: any program of this Mac could read them',
);
export const errCopy = new Error('a copy is a folder named by an absolute path');
export const errCommit = new Error('a commit is named by its whole hash');

// value: git run through the door, found on `path` alone, with `home` as its home and nothing else of the process, and
// the folder of the copies, which it never climbs into to find a repository, and whose files it reads and removes
// below it.
export class Git implements Typed {
    readonly #ceiling: string;
    readonly #home: string;
    readonly #locks: Locks;
    readonly #path: string;
    readonly #runner: Runner;
    readonly #running = new Map<string, number>();

    constructor(runner: Runner, path: string, home: string, copies: Copies) {
        this.#ceiling = copies.at;
        this.#home = home;
        this.#locks = copies.locks;
        this.#path = path;
        this.#runner = runner;
    }

    async clone(context: Context, address: string, into: string): Promise<void> {
        if (!reached.test(address)) {
            throw errAddress;
        }
        if (!into.startsWith('/')) {
            throw errCopy;
        }
        await this.#run(
            context,
            '',
            'clone',
            '--quiet',
            '--no-checkout',
            '--no-tags',
            '--',
            address,
            into,
        );
    }

    async fetch(context: Context, address: string, copy: string): Promise<string> {
        if (!reached.test(address)) {
            throw errAddress;
        }
        if (!copy.startsWith('/')) {
            throw errCopy;
        }
        await this.#run(context, copy, 'fetch', '--quiet', '--no-tags', '--', address, 'HEAD');
        return await this.#hash(context, copy, 'FETCH_HEAD');
    }

    async checkout(context: Context, copy: string, at: string): Promise<void> {
        if (!copy.startsWith('/')) {
            throw errCopy;
        }
        if (!commit.test(at)) {
            throw errCommit;
        }
        const below = this.#below(copy);
        await this.#unlocked(context, copy, below);
        await this.#run(context, copy, 'checkout', '--quiet', '--force', '--detach', at);
        await this.#run(context, copy, 'reset', '--quiet', '--hard', at);
        await this.#run(context, copy, 'clean', '--quiet', '--force', '--force', '-d', '-x');
    }

    async status(context: Context, copy: string): Promise<readonly string[]> {
        if (!copy.startsWith('/')) {
            throw errCopy;
        }
        const said = await this.#run(
            context,
            copy,
            '--no-optional-locks',
            'status',
            '--porcelain',
            '--untracked-files=all',
            '--ignored',
            '-z',
        );
        return said.split('\0').filter((one) => one !== '');
    }

    async head(context: Context, copy: string): Promise<string> {
        if (!copy.startsWith('/')) {
            throw errCopy;
        }
        return await this.#hash(context, copy, 'HEAD');
    }

    async changed(
        context: Context,
        copy: string,
        from: string,
        to: string,
    ): Promise<readonly string[]> {
        if (!copy.startsWith('/')) {
            throw errCopy;
        }
        if (!commit.test(from) || !commit.test(to)) {
            throw errCommit;
        }
        const said = await this.#run(
            context,
            copy,
            'diff',
            '--name-only',
            '--no-renames',
            from,
            to,
            '--',
        );
        return fields(said).toSorted(byBytes);
    }

    async #hash(context: Context, copy: string, of: string): Promise<string> {
        const said = await this.#run(
            context,
            copy,
            'rev-parse',
            '--verify',
            '--end-of-options',
            `${of}^{commit}`,
        );
        const hash = trimmed(said);
        if (!commit.test(hash)) {
            throw failed.of(`git named no commit: ${hash}`);
        }
        return hash;
    }

    // value: a copy by its path below the folder of the copies, where its files are reached; one outside it is errCopy.
    #below(copy: string): string {
        const above = this.#ceiling.endsWith('/') ? this.#ceiling : `${this.#ceiling}/`;
        if (!copy.startsWith(above) || copy.length === above.length) {
            throw errCopy;
        }
        return copy.slice(above.length);
    }

    // invariant: the lock git takes on the index of a copy is taken away only while no run of git this program started
    // on that copy is going, so only a lock a run cut short left: the runner answers once every process it started has
    // ended, and the engine that holds the copies is one, by the lock of its state. A lock is removed only as it was
    // read, and a copy that holds none is left as it is.
    async #unlocked(context: Context, copy: string, below: string): Promise<void> {
        if ((this.#running.get(copy) ?? 0) > 0) {
            return;
        }
        const name = `${below}/${indexLock}`;
        let lock: Read;
        try {
            lock = await this.#locks.read(context, name, lockMost);
        } catch (error) {
            if (held(error)?.mode === noFile) {
                return;
            }
            throw error;
        }
        await this.#locks.remove(context, name, lock.seen);
    }

    // invariant: git runs in the copy by `-C`, never by the folder of the engine, and never climbs into the folder of
    // the copies to find a repository: a copy that holds none is a failure, never the repository of a folder above it.
    // A run that ended on a failure is a failure carrying what git said. Each run is counted on its copy while it goes.
    async #run(context: Context, copy: string, ...words: readonly string[]): Promise<string> {
        this.#running.set(copy, (this.#running.get(copy) ?? 0) + 1);
        let ran: Ran;
        try {
            ran = await this.#runner.run(context, {
                args: [...guarded, ...(copy === '' ? [] : ['-C', copy]), ...words],
                env: [
                    ...sealed,
                    `PATH=${this.#path}`,
                    `HOME=${this.#home}`,
                    `GIT_CEILING_DIRECTORIES=${this.#ceiling}`,
                ],
                program: 'git',
            });
        } finally {
            const left = (this.#running.get(copy) ?? 1) - 1;
            if (left === 0) {
                this.#running.delete(copy);
            } else {
                this.#running.set(copy, left);
            }
        }
        if (ran.exit !== 0) {
            throw failed.of(trimmed(`git ${words[0] ?? ''}: ${ran.errors} ${ran.output}`));
        }
        return ran.output;
    }
}
