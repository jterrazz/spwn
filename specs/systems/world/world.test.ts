import { afterEach, describe, expect, test } from 'bun:test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { macOS, ubuntu } from '../__setup__/kit.ts';
import { refusal } from '../__setup__/proof.ts';
import { settled } from '../__setup__/settle.ts';
import { unclosed, world } from '../__setup__/world.ts';

function ran(
    path: string,
    cwd: string,
    argv: string[],
    options: { readonly env?: Record<string, string>; readonly stdin?: string } = {},
): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync(['/bin/sh', '-c', 'exec "$@"', 'sh', ...argv], {
        cwd,
        env: { ...options.env, PATH: path },
        stdin: options.stdin === undefined ? 'ignore' : Buffer.from(options.stdin),
    });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

const chime = join(import.meta.dir, '__fixtures__/chime.ts');

describe('world', () => {
    afterEach(settled);

    test('a modelled program answers by its model, and its runs are counted', async () => {
        // Given - a world of Ubuntu, and two runs a real run attested
        const linux = await world(ubuntu());
        const answered = [
            ran(linux.path, linux.home, ['uname', '-s']),
            ran(linux.path, linux.home, ['true']),
        ];

        // Then - each answers by its model, and both are counted as attested
        expect(answered).toStrictEqual([
            { exit: 0, stderr: '', stdout: 'Linux\n' },
            { exit: 0, stderr: '', stdout: '' },
        ]);
        expect(linux.close()).toStrictEqual({
            declared: [],
            ran: ['uname -s', 'true'],
            unattested: [],
        });
    });

    test('the state one run leaves is the state the next run reads', async () => {
        // Given - a world of a Mac holding one machine, renamed between two lists, tart pointed at its home
        const mac = await world(macOS(), { ground: { '.tart/vms/alpha/config.json': '{}\n' } });
        const env = { TART_HOME: `${mac.home}/.tart` };
        const answered = [
            ran(mac.path, mac.home, ['tart', 'list', '--quiet'], { env }).stdout,
            ran(mac.path, mac.home, ['tart', 'rename', 'alpha', 'beta'], { env }).exit,
            ran(mac.path, mac.home, ['tart', 'list', '--quiet'], { env }).stdout,
        ];

        // Then - the second list reads the rename, and every answer is counted unattested
        expect(answered).toStrictEqual(['alpha\n', 0, 'beta\n']);
        expect(mac.close().unattested).toStrictEqual([
            'tart list --quiet',
            'tart rename <from> <to>',
            'tart list --quiet',
        ]);
    });

    test('a program no model answers fails the proof that ran it, though the host has it', async () => {
        // Given - a world of Ubuntu, and a run of a program every host keeps
        const linux = await world(ubuntu());
        const done = ran(linux.path, linux.home, ['ls', '/']);

        // Then - the host's own never runs, and closing the world fails
        expect([done.exit, done.stdout]).toStrictEqual([127, '']);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `ls /` answers on ubuntu-24.04: add a case',
        );
    });

    test('a program modelled for another system is refused, whatever the host keeps', async () => {
        // Given - a world of Ubuntu, and a run of tart, a program of the Mac alone
        const linux = await world(ubuntu());
        const done = ran(linux.path, linux.home, ['tart', '--version'], {
            env: { TART_HOME: `${linux.home}/.tart` },
        });

        // Then - it is refused as the in-process kit refuses it
        expect(done.exit).toBe(127);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: ubuntu-24.04 has no tart: a step runs a program the system has',
        );
    });

    test('a run its model has no claim for fails the proof that ran it', async () => {
        // Given - a world of Ubuntu, and a run of git no claim covers
        const linux = await world(ubuntu());
        const done = ran(linux.path, linux.home, ['git', 'frobnicate']);

        // Then - it is refused, and closing the world fails
        expect(done.exit).toBe(127);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `git frobnicate` answers on ubuntu-24.04: add a case',
        );
    });

    test('a run that points its program elsewhere than the world, or starts outside it, is refused', async () => {
        // Given - a Mac's machine, deleted with tart pointed elsewhere, and a list started outside the world's home
        const mac = await world(macOS(), { ground: { '.tart/vms/alpha/config.json': '{}\n' } });
        const elsewhere = ran(mac.path, mac.home, ['tart', 'delete', 'alpha'], {
            env: { TART_HOME: '/somewhere/else' },
        });
        const outside = ran(mac.path, mac.folder, ['tart', 'list', '--quiet'], {
            env: { TART_HOME: `${mac.home}/.tart` },
        });

        // Then - both are refused, and the machine is still there
        expect([elsewhere.exit, outside.exit]).toStrictEqual([127, 127]);
        expect(refusal(() => mac.close())).toBe(
            `a fake system refused 2 runs: tart runs with TART_HOME=${mac.home}/.tart: this run gave TART_HOME=/somewhere/else; a run started in ${mac.folder}, outside the world's home ${mac.home}, where no state is held`,
        );
    });

    test('a stand-in a proof declares answers from its input and its state, counted as declared', async () => {
        // Given - a world with a stand-in the proof declares, handed an input, then run twice
        const linux = await world(ubuntu(), { declared: chime });
        const answered = [
            ran(linux.path, linux.home, ['chime', 'hear'], { stdin: 'a line\n' }).stdout,
            ran(linux.path, linux.home, ['chime', 'ding']).stdout,
            ran(linux.path, linux.home, ['chime', 'dong']).stdout,
        ];

        // Then - it answers its input, then from the state its runs left, each counted as declared
        expect(answered).toStrictEqual(['a line\n', 'ding\n', 'ding\ndong\n']);
        expect(linux.close().declared).toStrictEqual([
            'chime hear',
            'chime <word>',
            'chime <word>',
        ]);
    });

    test('a stand-in under the name of a program the host keeps is refused', async () => {
        // Given - a stand-in named ssh

        // Then - the world refuses it before any run
        expect(
            await world(ubuntu(), { declared: join(import.meta.dir, '__fixtures__/ssh.ts') }).catch(
                (error: unknown) =>
                    refusal(() => {
                        throw error;
                    }),
            ),
        ).toBe('`ssh` is a program this host keeps: a proof declares only a program no system has');
    });

    test('a stale lock is a refusal written down', async () => {
        // Given - a world whose lock a run that died left behind
        const linux = await world(ubuntu());
        mkdirSync(join(linux.folder, 'lock'));
        const done = ran(linux.path, linux.home, ['true']);

        // Then - the run is refused, and closing the world says why
        expect(done.exit).toBe(127);
        expect(refusal(() => linux.close())).toBe(
            `a fake system refused 1 run: the world at ${linux.folder} stayed locked 2000 ms, so this run read no state`,
        );
    }, 10_000);

    test('a world never closed is taken away and named at the end of its test', async () => {
        // Given - a world the proof forgot to close
        const linux = await world(ubuntu());

        // Then - it is named among the worlds left open, and its folder is gone
        expect(unclosed()).toStrictEqual([linux.folder]);
        expect(await Bun.file(join(linux.folder, 'world.json')).exists()).toBe(false);
    });
});
