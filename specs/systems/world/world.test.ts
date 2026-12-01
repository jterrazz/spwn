import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';

import { macOS, ubuntu } from '../__setup__/kit.ts';
import { refusal } from '../__setup__/proof.ts';
import { world } from '../__setup__/world.ts';

function ran(path: string, argv: string[]): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync(['/bin/sh', '-c', 'exec "$@"', 'sh', ...argv], {
        env: { PATH: path },
    });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

describe('world', () => {
    test('a modelled program answers by its model, and its runs are counted', async () => {
        // Given - a world of Ubuntu, and two runs a real run attested
        const linux = await world(ubuntu());
        const answered = [ran(linux.path, ['uname', '-s']), ran(linux.path, ['true'])];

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
        // Given - a world of a Mac holding one machine, renamed between two lists
        const mac = await world(macOS(), { ground: { '.tart/vms/alpha/config.json': '{}\n' } });
        const answered = [
            ran(mac.path, ['tart', 'list', '--quiet']).stdout,
            ran(mac.path, ['tart', 'rename', 'alpha', 'beta']).exit,
            ran(mac.path, ['tart', 'list', '--quiet']).stdout,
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
        const done = ran(linux.path, ['ls', '/']);

        // Then - the host's own never runs, and closing the world fails
        expect([done.exit, done.stdout]).toStrictEqual([127, '']);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `ls /` answers on ubuntu-24.04: add a case',
        );
    });

    test('a run its model has no claim for fails the proof that ran it', async () => {
        // Given - a world of Ubuntu, and a run of git no claim covers
        const linux = await world(ubuntu());
        const done = ran(linux.path, ['git', 'frobnicate']);

        // Then - it is refused, and closing the world fails
        expect(done.exit).toBe(127);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `git frobnicate` answers on ubuntu-24.04: add a case',
        );
    });

    test('a stand-in a proof declares answers, counted as declared, and stands for no modelled program', async () => {
        // Given - a world with a stand-in the proof declares, run twice
        const linux = await world(ubuntu(), {
            declared: join(import.meta.dir, '__fixtures__/chime.ts'),
        });
        const answered = [
            ran(linux.path, ['chime', 'ding']).stdout,
            ran(linux.path, ['chime', 'dong']).stdout,
        ];

        // Then - it answers from the state its runs left, counted as declared
        expect(answered).toStrictEqual(['ding\n', 'ding\ndong\n']);
        expect(linux.close()).toStrictEqual({
            declared: ['chime <word>', 'chime <word>'],
            ran: ['chime <word>', 'chime <word>'],
            unattested: [],
        });
    });
});
