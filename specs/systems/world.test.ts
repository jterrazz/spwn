import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';

import { macOS, ubuntu } from './__setup__/systems.ts';
import { world } from './__setup__/world.ts';

function refusal(act: () => unknown): string {
    try {
        act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return 'answered';
}

function ran(path: string, argv: string[]): { exit: number; stderr: string; stdout: string } {
    const done = Bun.spawnSync(['/bin/sh', '-c', 'exec "$@"', 'sh', ...argv], {
        env: { PATH: path },
    });
    return { exit: done.exitCode, stderr: done.stderr.toString(), stdout: done.stdout.toString() };
}

describe('a world of fake programs on the PATH, which any engine runs', () => {
    test('a modelled program answers by its model, and its runs are counted', async () => {
        const linux = await world(ubuntu());
        expect(ran(linux.path, ['uname', '-s'])).toEqual({
            exit: 0,
            stderr: '',
            stdout: 'Linux\n',
        });
        expect(ran(linux.path, ['true'])).toEqual({ exit: 0, stderr: '', stdout: '' });
        expect(linux.close()).toEqual({ declared: [], ran: ['uname -s', 'true'], unattested: [] });
    });

    test('the state one run leaves is the state the next run reads', async () => {
        const mac = await world(macOS(), { ground: { '.tart/vms/alpha/config.json': '{}\n' } });
        expect(ran(mac.path, ['tart', 'list', '--quiet']).stdout).toBe('alpha\n');
        expect(ran(mac.path, ['tart', 'rename', 'alpha', 'beta']).exit).toBe(0);
        expect(ran(mac.path, ['tart', 'list', '--quiet']).stdout).toBe('beta\n');
        expect(mac.close().unattested).toEqual([
            'tart list --quiet',
            'tart rename <from> <to>',
            'tart list --quiet',
        ]);
    });

    test('a program no model answers fails the proof that ran it, though the host has it', async () => {
        const linux = await world(ubuntu());
        const done = ran(linux.path, ['ls', '/']);
        expect(done.exit).toBe(127);
        expect(done.stdout).toBe('');
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `ls /` answers on ubuntu-24.04: add a case',
        );
    });

    test('a run its model has no claim for fails the proof that ran it', async () => {
        const linux = await world(ubuntu());
        expect(ran(linux.path, ['git', 'frobnicate']).exit).toBe(127);
        expect(refusal(() => linux.close())).toBe(
            'a fake system refused 1 run: nobody has proven what `git frobnicate` answers on ubuntu-24.04: add a case',
        );
    });

    test('a stand-in a proof declares answers, counted as declared, and stands for no modelled program', async () => {
        const declared = join(import.meta.dir, '__fixtures__/chime.ts');
        const linux = await world(ubuntu(), { declared });
        expect(ran(linux.path, ['chime', 'ding']).stdout).toBe('ding\n');
        expect(ran(linux.path, ['chime', 'dong']).stdout).toBe('ding\ndong\n');
        expect(linux.close()).toEqual({
            declared: ['chime <word>', 'chime <word>'],
            ran: ['chime <word>', 'chime <word>'],
            unattested: [],
        });
    });
});
