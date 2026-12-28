import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { cleaned, copying } from '../../../__tests__/machine/copying.ts';
import { Copier } from '../../../internal/application/copy.ts';
import { Marks, unkept } from '../../../internal/application/marks.ts';

// value: a door that cannot place a path.
async function failed(): Promise<never> {
    return await Promise.reject(new Error('the disk failed'));
}

// value: the whole words of the failure a copy threw, `none` when it threw none.
async function words(copier: Copier, source: string): Promise<string> {
    try {
        await copier.copy(background(), { destination: 'build:~/', overwrite: '', source });
    } catch (error) {
        return held(error)?.message ?? `not a failure: ${String(error)}`;
    }
    return 'none';
}

afterAll(cleaned);

describe('apart', () => {
    test('a private folder really standing in sight is refused as one, and a place the door cannot read in its words', async () => {
        // Given - a home whose keys lie in a folder in sight, the same home behind a door that fails, and no home
        const c = await copying();
        rmSync(join(c.mac, '.ssh'), { recursive: true });
        mkdirSync(join(c.mac, 'dotfiles/ssh'), { recursive: true });
        writeFileSync(join(c.mac, 'dotfiles/ssh/config'), 'Host *\n');
        symlinkSync('dotfiles/ssh', join(c.mac, '.ssh'));
        const { files, guests, mac, machines } = c;
        const failing = { ...files, under: failed };
        const unread = async () => await Promise.resolve({ files: failing, path: mac });
        const given = { guests, machines, marks: new Marks(unkept()), project: mac };
        const blind = new Copier({ ...given, home: unread });
        const homeless = new Copier({ ...given, home: undefined });

        // When - a copy of the config in sight is asked of each
        const source = `${mac}/dotfiles/ssh/config`;
        const said: string[] = [];
        for (const copier of [c.copier, blind, homeless]) {
            said.push(await words(copier, source));
        }

        // Then - each says its own reason
        expect(said).toStrictEqual([
            `machine.bad-path: ${source}: one of the private folders of your home (.ssh, .gnupg, Library, .config, .local) really lies there, and a copy never reaches them`,
            `machine.bad-path: ${source}: the disk failed`,
            `machine.bad-path: ${source}: Spwn was handed no home folder, and a copy needs one`,
        ]);
    });
});
