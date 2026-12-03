import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../kernel/confirmation/context.ts';
import { fleet, released } from '../__setup__/machines.ts';

const core = join(import.meta.dir, '../../..');

function filesUnder(folder: string): readonly string[] {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
        .map((entry) => join(entry.parentPath, entry.name));
}

afterEach(settled);

describe('seams', () => {
    afterEach(released);

    test('the vault delivery is handed to no brick: no file of the Machine space and not core.ts names it', () => {
        // Given - every source of the Machine space, and the file that composes it
        const files = [...filesUnder(join(core, 'machine')), join(core, 'core.ts')];

        // Then - none names deliver
        expect(
            files.filter((file) => /\bdeliver\b/u.test(readFileSync(file, 'utf8'))),
        ).toStrictEqual([]);
    });

    test('the composition never sets the journal keep of the engine: only a proof keeps an ended act', () => {
        // Given - the file that composes the core
        const source = readFileSync(join(core, 'core.ts'), 'utf8');

        // Then - it names no keep
        expect(/\bkeep\b/u.test(source)).toBe(false);
    });

    test('the hypervisor is opened behind the marker alone: with none, machines.list is machine.unmarked and tart is never run, though a guest stands there', async () => {
        // Given - the composed core over a home with no marker, whose tart holds a running guest
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - the machines are listed
        const [exit, , refused] = await on.run('machines', 'list');

        // Then - refused for the marker, `tart` never run and its folder never opened
        expect([
            exit,
            refused.includes('machine.unmarked'),
            on.asked,
            on.spied.folders,
        ]).toStrictEqual([1, true, [], []]);
    });

    test('in a home with no marker the engine has no machine of its own: nothing needs the owner, and opening spells no ssh file, as the oracle on a Mac whose machines are not its own', async () => {
        // Given - the composed core over a home with no marker
        const on = await fleet([{ name: 'dev', running: true }], { unmarked: true });

        // When - the core opens, then the needs are listed
        await on.core.open(background());
        const needs = await on.run('needs', 'list');

        // Then - no need and no machine counted, no ssh file in the state folder, `tart` never run
        expect(needs).toStrictEqual([0, '{"needs":[],"counts":[]}', '']);
        expect([existsSync(join(on.state, 'ssh')), on.asked]).toStrictEqual([false, []]);
    });

    test('the core opens by spelling the ssh files of this Mac in the state folder, before any part opens', async () => {
        // Given - the composed core behind the marker, over a state folder that holds no ssh files
        const on = await fleet([{ name: 'dev', running: true }]);

        // When - the core opens
        await on.core.open(background());

        // Then - the state folder holds the ssh files the owner's ssh reaches the machines through
        expect(readdirSync(join(on.state, 'ssh')).toSorted()).toStrictEqual([
            'config',
            'device.pub',
            'included',
            'known_hosts',
        ]);
    });
});
