import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../kernel/confirmation/context.ts';
import { bench } from '../__setup__/bench.ts';

const core = join(import.meta.dir, '../../..');

function filesUnder(folder: string): readonly string[] {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.tsx?$/u.test(entry.name))
        .map((entry) => join(entry.parentPath, entry.name));
}

describe('seams', () => {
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

    test('the hypervisor is opened behind the marker alone: with none, machines.list is machine.unmarked and tart is never opened', async () => {
        // Given - the composed core over a home with no marker
        const on = await bench();

        // When - the machines are listed
        const [exit, , refused] = await on.run('machines', 'list');

        // Then - refused for the marker, and nothing of the system tart opens on was read
        expect([exit, refused.includes('machine.unmarked'), on.spied.system]).toStrictEqual([
            1,
            true,
            [],
        ]);
    });

    test('the core opens by spelling the ssh files of this Mac in the state folder, before any part opens', async () => {
        // Given - the composed core over a state folder that holds no ssh files
        const on = await bench();

        // When - the core opens
        await on.core.open(background());

        // Then - the state folder holds the ssh files the owner's ssh reaches the machines through
        expect(readdirSync(on.state)).toContain('ssh');
    });
});
