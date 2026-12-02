import { byBytes } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { failed } from '../../contract/errors.ts';
import type { Git as Typed } from '../../contract/git.ts';
import type { Runner } from '../../contract/local.ts';
import { fields, trimmed } from '../domain/spaces.ts';

// invariant: every run of git carries these words first and this environment whole: no system or global file of the
// owner is read, no hook runs, no protocol but https and ssh is spoken, and nothing asks at a terminal or for a
// password.
const guarded = [
    '-c',
    'core.hooksPath=/dev/null',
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
    'GIT_SSH_COMMAND=ssh -o BatchMode=yes',
] as const;

// value: an address git reaches over https or ssh, as the Go's expression says it, whose `\s` is the space of ASCII
// alone: a tab, a new line, a form feed, a return and a space.
const reached =
    /^(?:https:\/\/[^\t\n\f\r /@]+\/[^\t\n\f\r ]+|ssh:\/\/[^\t\n\f\r ]+|[\w.-]+@[A-Za-z0-9.-]+:[^\t\n\f\r ]+)$/u;
const commit = /^[0-9a-f]{40,64}$/u;

export const errAddress = new Error('an address git reaches over https or ssh alone');
export const errCopy = new Error('a copy is a folder named by an absolute path');
export const errCommit = new Error('a commit is named by its whole hash');

// value: git run through the door, found on `path` alone, with `home` as its home and nothing else of the process, and
// `ceiling`, the folder of the copies, which it never climbs into to find a repository.
export class Git implements Typed {
    readonly #ceiling: string;
    readonly #home: string;
    readonly #path: string;
    readonly #runner: Runner;

    constructor(runner: Runner, path: string, home: string, ceiling: string) {
        this.#ceiling = ceiling;
        this.#home = home;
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
        await this.#run(context, copy, 'checkout', '--quiet', '--force', '--detach', at);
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

    // invariant: git runs in the copy by `-C`, never by the folder of the engine, and never climbs into the folder of
    // the copies to find a repository: a copy that holds none is a failure, never the repository of a folder above it.
    // A run that ended on a failure is a failure carrying what git said.
    async #run(context: Context, copy: string, ...words: readonly string[]): Promise<string> {
        const ran = await this.#runner.run(context, {
            args: [...guarded, ...(copy === '' ? [] : ['-C', copy]), ...words],
            env: [
                ...sealed,
                `PATH=${this.#path}`,
                `HOME=${this.#home}`,
                `GIT_CEILING_DIRECTORIES=${this.#ceiling}`,
            ],
            program: 'git',
        });
        if (ran.exit !== 0) {
            throw failed.of(trimmed(`git ${words[0] ?? ''}: ${ran.errors} ${ran.output}`));
        }
        return ran.output;
    }
}
