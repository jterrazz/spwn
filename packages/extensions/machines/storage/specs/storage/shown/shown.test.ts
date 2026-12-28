import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    asleep,
    cleared,
    homedWith,
    laid,
    mac,
    npmHome,
    replacedIn,
    swapping,
    unsure,
} from '../../../__tests__/storage/homes.ts';
import { context } from '../../../__tests__/storage/said.ts';
import { machineOff, untold } from '../../../contract/storage.ts';
import { storage } from '../../../extension.ts';
import { erase } from '../../../internal/application/acts.ts';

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

describe('shown', () => {
    afterEach(settled);

    afterAll(cleared);

    test('another folder at the place since the question asks again, and the name typed for that one erases it', async () => {
        // Given - the question of an erase, then another folder at the place
        const { here, root, seen } = await asked();
        replacedIn(root);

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
        const here = await homedWith(storage(), root, swapping(root));

        // When - it is erased
        const refused = await erase(context, here, { plugin: 'npm' })
            .then(() => 'erased')
            .catch(String);

        // Then - it is said to be another folder, left there, and both folders are there
        expect(refused).toContain('storage.replaced');
        expect([
            existsSync(join(root, '.npm', 'new')),
            existsSync(join(root, 'aside', '_logs', 'a.log')),
        ]).toStrictEqual([true, true]);
    });

    test('a name typed with no mark, as a script does, erases what is there as before', async () => {
        // Given - the question of an erase, then another folder at the place
        const { here, root } = await asked();
        replacedIn(root);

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

    test('a folder removed and made again since the question asks again, whatever number it is given', async () => {
        // Given - the question of an erase, then the folder removed and made again
        const { here, root, seen } = await asked();
        rmSync(join(root, '.npm'), { recursive: true });
        mkdirSync(join(root, '.npm'), { mode: 0o700 });

        // When - the name is typed for the folder shown
        const [code] = said(await erased(here, { seen, typed: 'npm' }));

        // Then - it is asked again, and the folder is kept
        expect([code, existsSync(join(root, '.npm'))]).toStrictEqual([
            'confirmation.changed',
            true,
        ]);
    });

    test('a folder that is a link is refused before anyone is asked, so no answer takes the folder put there next', async () => {
        // Given - a home where npm's folder is a link
        const root = laid({ 'real/a': 'a' });
        symlinkSync(join(root, 'real'), join(root, '.npm'));
        const here = newMachine(mac, storage()).homed(root);

        // When - the erase is asked with no word, on the wire and as a command, then with its name
        const first = said(await erased(here, {}));
        const command = await here.command('storage', 'erase', '--on', mac, 'npm');
        const [then] = said(await erased(here, { typed: 'npm' }));

        // Then - each says why, none is a question, and what the link names is kept
        expect([first, then]).toStrictEqual([['storage.linked', ''], 'storage.linked']);
        expect(command[2]).toStartWith('storage.linked: .npm');
        expect(existsSync(join(root, 'real', 'a'))).toBe(true);
    });

    test('a home that does not open is refused before anyone is asked', async () => {
        // Given - a machine whose home does not open
        const here = newMachine('dev', storage()).hosted();

        // When - the erase is asked with no word, on the wire and as a command
        const asking = { call: 'storage.erase', input: { machine: 'dev', plugin: 'npm' } };
        const first = said(await here.served(asking));
        const command = await here.command('storage', 'erase', '--on', 'dev', 'npm');

        // Then - each says why, and none is a question
        expect(first).toStrictEqual(['storage.no-home', '']);
        expect(command[2]).toStartWith('storage.no-home: dev');
    });

    test('a stopped machine is said to be stopped, with how to start it, and never spoken of links', async () => {
        // Given - a machine that is stopped
        const opened = await homedWith(storage(), laid(npmHome), asleep);
        const here = opened.hosted();

        // When - an erase is asked with no word and with its name, and a move with its name
        const [first] = said(await erased(here, {}));
        const named = await here.command(
            'storage',
            'erase',
            '--on',
            mac,
            'npm',
            '--confirm',
            'npm',
        );
        const moved = await here.command('storage', 'move', '--on', mac, 'npm', '--confirm', 'npm');

        // Then - each says so of the machine, and the words give the command that starts it
        const off = `storage.machine-off: ${mac}`;
        expect(first).toBe('storage.machine-off');
        expect([named, moved]).toStrictEqual([
            [2, '', off],
            [2, '', off],
        ]);
        expect(machineOff.when).toStartWith('the machine is stopped');
        expect(machineOff.repair).toContain('`spwn-next machines start <machine>`');
    });

    test('a folder its disk does not tell from another is never erased, however it is asked', async () => {
        // Given - a home whose disk does not say when a folder was made
        const root = laid(npmHome);
        const here = await homedWith(storage(), root, unsure);

        // When - the erase is asked with no word, answered with a mark, given its name alone, and commanded with --confirm
        const wire = [{}, { seen: '0123456789abcdef', typed: 'npm' }, { typed: 'npm' }];
        const codes: string[] = [];
        for (const word of wire) {
            const [code] = said(await erased(here, word));
            codes.push(code);
        }
        const command = ['storage', 'erase', '--on', mac, 'npm'];
        const asking = await here.command(...command);
        const confirmed = await here.command(...command, '--confirm', 'npm');

        // Then - each says the same doubt, and the folder is kept whole
        expect(codes).toStrictEqual(['storage.untold', 'storage.untold', 'storage.untold']);
        expect([asking, confirmed]).toStrictEqual([
            [2, '', 'storage.untold: .npm'],
            [2, '', 'storage.untold: .npm'],
        ]);
        expect(existsSync(join(root, '.npm', '_logs', 'a.log'))).toBe(true);
    });

    test('no way out of a folder its disk does not tell offers a name typed', () => {
        // Given - the refusal of such a folder
        const { repair } = untold;

        // Then - it says to erase the folder by hand, and never --confirm
        expect(repair).toContain('by hand');
        expect(repair).not.toContain('--confirm');
    });
});
