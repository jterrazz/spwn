import { judgeOf, realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { asLook, background } from '@spwn/core/kernel/confirmation/context';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { cloneFor } from '../cloned.ts';
import { cleared, short } from './__setup__/ground.ts';

const path = dirname(Bun.which('git') ?? '/usr/bin/git');

afterEach(cleared);

// value: git as a person runs it whose files no one else may write, whatever the host gives a new file.
function gitIn(folder: string, ...args: readonly string[]): string {
    const env = { GIT_CONFIG_NOSYSTEM: '1', HOME: folder, PATH: path };
    const ran = Bun.spawnSync(
        ['/bin/sh', '-c', 'umask 022; exec git "$@"', 'git', '-C', folder, ...args],
        { env },
    );
    if (ran.exitCode !== 0) {
        throw new Error(`git ${args.join(' ')}: ${ran.stderr.toString()}`);
    }
    return ran.stdout.toString().trim();
}

// value: a clone of two commits, `main` at the first and `other` at the second.
function laid(): { readonly at: string; readonly first: string; readonly second: string } {
    const at = join(short(), 'fleet');
    mkdirSync(at, { mode: 0o755 });
    gitIn(at, 'init', '-q', '-b', 'main');
    gitIn(at, 'config', 'user.name', 'proof');
    gitIn(at, 'config', 'user.email', 'proof@spwn.invalid');
    const commits = ['one', 'two'].map((said) => {
        writeFileSync(join(at, 'said'), said);
        gitIn(at, 'add', '-A');
        gitIn(at, 'commit', '-q', '-m', said);
        return gitIn(at, 'rev-parse', 'HEAD');
    });
    const [first = '', second = ''] = commits;
    gitIn(at, 'branch', 'other');
    gitIn(at, 'reset', '-q', '--hard', first);
    return { at, first, second };
}

describe('cloned', () => {
    // invariant: the real git, the real files and a move that falls between the reading of the files and the answer of
    // git: what a look keeps is the commit the clone stands on, and what is no look asks git.
    test.each([
        ['checks another branch out', ['checkout', '-q', 'other'], ['checkout', '-q', 'main']],
        ['is reset', ['reset', '-q', '--hard', 'other'], ['reset', '-q', '--hard', 'ORIG_HEAD']],
    ])('a clone that %s and comes back while git answers', async (_how, there, back) => {
        // Given - a clone read by a clock on which its files are old, and a git around whose first run it moves
        const { at, first, second } = laid();
        const kernel = realKernel((code) => {
            throw new Error(`the proof asked to end with ${String(code)}`);
        });
        const clock = { ...kernel.clock, now: () => kernel.clock.now() + 60_000 };
        let runs = 0;
        const programs: Runner = {
            run: async (_context, { args = [], env = [], program }) => {
                runs += 1;
                if (runs === 1) {
                    gitIn(at, ...there);
                }
                const ran = Bun.spawnSync([program, ...args], {
                    env: Object.fromEntries(
                        env.map((one) => {
                            const cut = one.indexOf('=');
                            return [one.slice(0, cut), one.slice(cut + 1)];
                        }),
                    ),
                });
                if (runs === 1) {
                    gitIn(at, ...back);
                }
                return await Promise.resolve({
                    errors: ran.stderr.toString(),
                    exit: ran.exitCode ?? 1,
                    output: ran.stdout.toString(),
                });
            },
        };
        const { head } = cloneFor({
            data: join(at, '..', 'data'),
            home: at,
            judged: judgeOf({ ...kernel, clock }, []),
            path,
            programs,
        });

        // When - three looks read its HEAD, then a plan does
        const look = asLook(background());
        const read = [await head(look, at), await head(look, at), await head(look, at)];
        const looked = runs;
        const planned = await head(background(), at);

        // Then - the first saw the move, the others the clone as it stands with one more run, and the plan ran git
        expect(read).toStrictEqual([second, first, first]);
        expect([looked, planned, runs]).toStrictEqual([2, first, 3]);
    });
});
