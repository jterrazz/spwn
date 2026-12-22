import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import type { Home } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { storage } from '../../../extension.ts';
import { erase } from '../../../internal/application/acts.ts';
import { cleared, laid, mac, npmHome } from '../__setup__/homes.ts';
import { context } from '../__setup__/said.ts';

// value: the erase of npm's folder as a face asks it on the wire, with what it was given back.
async function erased(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({
        call: 'storage.erase',
        input: { machine: mac, plugin: 'npm' },
        ...word,
    });
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

// value: This Mac, homed with npm's folder, and the mark the question of its erase showed.
async function asked(): Promise<{
    readonly here: Machine;
    readonly root: string;
    readonly seen: string;
}> {
    const root = laid(npmHome);
    const here = newMachine(mac, storage()).homed(root);
    const [code, seen] = said(await erased(here, {}));
    expect(code).toBe('confirmation.name-needed');
    expect(seen).toMatch(/^[0-9a-f]{16}$/u);
    return { here, root, seen };
}

// value: another folder at the place of npm's, as a tool that made it again leaves it.
function replaced(root: string): void {
    renameSync(join(root, '.npm'), join(root, 'aside'));
    mkdirSync(join(root, '.npm'), { mode: 0o700 });
    writeFileSync(join(root, '.npm', 'new'), 'new', { mode: 0o600 });
}

describe('shown', () => {
    afterEach(settled);

    afterAll(cleared);

    test('another folder at the place since the question asks again, and the name typed for that one erases it', async () => {
        // Given - the question of an erase, then another folder at the place
        const { here, root, seen } = await asked();
        replaced(root);

        // When - the name is typed for the folder shown, then for the one there now
        const [code, now] = said(await erased(here, { seen, typed: 'npm' }));
        const kept = existsSync(join(root, '.npm', 'new'));
        const [again] = said(await erased(here, { seen: now, typed: 'npm' }));

        // Then - the first is asked again with another mark and erases nothing, the second erases
        expect([code, now === seen, kept]).toStrictEqual(['confirmation.changed', false, true]);
        expect([again, existsSync(join(root, '.npm'))]).toStrictEqual(['', false]);
        expect(existsSync(join(root, 'aside', '_logs', 'a.log'))).toBe(true);
    });

    test('a folder that only holds other files since the question is the one shown, and goes', async () => {
        // Given - the question of an erase, then a file more in the folder
        const { here, root, seen } = await asked();
        writeFileSync(join(root, '.npm', 'more'), 'more', { mode: 0o600 });

        // When - the name is typed for the folder shown
        const [code] = said(await erased(here, { seen, typed: 'npm' }));

        // Then - it is erased
        expect([code, existsSync(join(root, '.npm'))]).toStrictEqual(['', false]);
    });

    test('a folder put at the place once the erase looked is refused by the home, and kept', async () => {
        // Given - a home where another folder takes the place right before the one shown is erased
        const root = laid(npmHome);
        const here = newMachine(mac, storage()).homed(root);
        const held = await here.home(context);
        const swapping: Home = {
            ...held,
            erase: async (asked, folder, identity) => {
                replaced(root);
                await held.erase(asked, folder, identity);
            },
        };
        Object.assign(here, { home: async () => await Promise.resolve(swapping) });

        // When - it is erased
        const refused = await erase(context, here, { plugin: 'npm' }).then(() => 'erased', String);

        // Then - it is refused as changed, and both folders are there
        expect(refused).toContain('system.changed');
        expect([
            existsSync(join(root, '.npm', 'new')),
            existsSync(join(root, 'aside', '_logs', 'a.log')),
        ]).toStrictEqual([true, true]);
    });

    test('a name typed with no mark, as a script does, erases what is there as before', async () => {
        // Given - the question of an erase, then another folder at the place
        const { here, root } = await asked();
        replaced(root);

        // When - the name is typed alone
        const [code] = said(await erased(here, { typed: 'npm' }));

        // Then - it is erased
        expect([code, existsSync(join(root, '.npm'))]).toStrictEqual(['', false]);
    });

    test('a folder that comes since a question that showed none asks again and stays', async () => {
        // Given - the question of an erase that finds nothing, then a folder at the place
        const root = laid({ '.zshrc': '' });
        const here = newMachine(mac, storage()).homed(root);
        const [, seen] = said(await erased(here, {}));
        mkdirSync(join(root, '.npm'), { mode: 0o700 });

        // When - the name is typed for what was shown
        const [code] = said(await erased(here, { seen, typed: 'npm' }));

        // Then - it is asked again, and the folder is kept
        expect([code, existsSync(join(root, '.npm'))]).toStrictEqual([
            'confirmation.changed',
            true,
        ]);
    });

    test('a home whose folder is a link asks with no mark, and the erase says why it refuses', async () => {
        // Given - a home where npm's folder is a link
        const root = laid({ 'real/a': 'a' });
        symlinkSync(join(root, 'real'), join(root, '.npm'));
        const here = newMachine(mac, storage()).homed(root);

        // When - the erase is asked with no word, then with its name
        const first = said(await erased(here, {}));
        const [then] = said(await erased(here, { typed: 'npm' }));

        // Then - the question has no mark, and the name erases nothing
        expect([first, then]).toStrictEqual([['confirmation.name-needed', ''], 'storage.linked']);
        expect(existsSync(join(root, 'real', 'a'))).toBe(true);
    });
});
