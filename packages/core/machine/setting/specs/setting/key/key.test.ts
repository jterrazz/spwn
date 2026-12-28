import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    doorOf,
    fails,
    key,
    motd,
    overwrite,
    painted,
    publicKey,
    read,
    seed,
    tree,
    wallpaper,
} from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

const his = "# the owner's greeting\nhello\n";

// value: the key `settings` as a Machinefile carries it out: one plan prepared, then the act it prepared, its failure
// said; a key that sets settings asks no rights, so it is handed a root that refuses.
async function carried(
    part: Extension,
    machine: Machine,
    wanted: string,
    ...gone: readonly string[]
): Promise<readonly [Prepared | undefined, string]> {
    const [settings] = part.keys ?? [];
    if (settings?.name !== 'settings' || settings.prepare === undefined) {
        throw new Error('the brick gives no key `settings` that carries out its own steps');
    }
    try {
        const prepared = await settings.prepare(background(), machine, wanted, gone);
        const [, failed] = (await prepared.carry?.(
            background(),
            async () => await Promise.reject(new Error('no root')),
        )) ?? [[], undefined];
        return [prepared, failed === undefined ? '' : fails(failed)];
    } catch (error) {
        return [undefined, fails(error)];
    }
}

function planned(
    prepared: Prepared | undefined,
): readonly (readonly [string, readonly string[]])[] {
    return (prepared?.steps ?? []).map((step) => [step.does(), step.files()]);
}

describe('key', () => {
    afterEach(settled);

    test('testTheKeySetsThroughTheMarkedBlocks: the key lands a block, plans its file, and plans nothing for a value kept', async () => {
        // Given - the owner's greeting, and the brick over it
        const home = seed({ '.motd': his });
        const store = new Store();
        const part = over(store, store, doorOf(home), [motd]);
        const dev = newMachine('dev', part);

        // When - the key sets a value, the same value again, then a setting nothing gives
        const [first, failed] = await carried(part, dev, '{"motd":"hi"}');
        const [again, failedAgain] = await carried(part, dev, '{"motd":"hi"}');
        const [, unknown] = await carried(part, dev, '{"motd":"hi","nothing":"at all"}');

        // Then - one step that writes the file, the block between its markers, nothing planned again, the stranger refused
        expect([
            planned(first),
            failed,
            read(home, '.motd')[0],
            planned(again),
            failedAgain,
            unknown,
        ]).toStrictEqual([
            [
                [
                    'set motd to hi\n.motd\n+ # >>> spwn setting motd >>>\n+ hi\n+ # <<< spwn setting motd <<<',
                    ['.motd'],
                ],
            ],
            '',
            `${his}# >>> spwn setting motd >>>\nhi\n# <<< spwn setting motd <<<\n`,
            [],
            '',
            'settings.unknown-setting: nothing',
        ]);
    });

    test('testTheKeyTakesBackOnlyWhatItKept: only a setting whose value this Mac keeps for the machine is taken back', async () => {
        // Given - a block the key set, beside a key Spwn never kept
        const home = seed({ '.motd': his, '.ssh/authorized_keys': `${publicKey(1)}\n` });
        const store = new Store();
        const part = over(store, store, doorOf(home), [motd, key]);
        const dev = newMachine('dev', part);
        await carried(part, dev, '{"motd":"hi"}');
        const keys = tree(home)['.ssh/authorized_keys'];

        // When - both are asked to be taken back
        const [prepared, failed] = await carried(part, dev, '{}', 'motd', 'key');
        const { 1: stillKept } = await store.get('dev', 'motd');

        // Then - motd alone is taken back, and its file is his again
        expect(prepared?.removes[0]?.steps[0]?.does()).toContain('- hi');
        expect([
            prepared?.removes.map((one) => one.item),
            failed,
            read(home, '.motd')[0],
            tree(home)['.ssh/authorized_keys'],
            stillKept,
        ]).toStrictEqual([['motd'], '', his, keys, false]);
    });

    test('testTheKeyLeavesOutABlockTheOwnerDeleted: a block he deleted is not written back, and the kept value stays the last', async () => {
        // Given - a block the key set, which the owner then deleted
        const home = seed({ '.motd': his });
        const store = new Store();
        const part = over(store, store, doorOf(home), [motd]);
        const dev = newMachine('dev', part);
        await carried(part, dev, '{"motd":"hi"}');
        overwrite(home, '.motd', his);

        // When - the file changes the value
        const [, failed] = await carried(part, dev, '{"motd":"hey"}');
        const [last] = await store.get('dev', 'motd');

        // Then - it is refused, the file stays his, and the kept value stays the last
        expect(failed).toContain('motd: .motd: a file no longer holds the block Spwn wrote there');
        expect([read(home, '.motd')[0], last]).toStrictEqual([his, 'hi']);
    });

    test('testThisMacsHomeIsUntouchedByTheKey: a file that sets by steps or blocks for This Mac refuses its plan, and its home stays', async () => {
        // Given - This Mac's home with the owner's configuration of git, and a value of motd kept for it
        const home = seed({ '.gitconfig': '[user]\n\tname = Owner\n' });
        const seen = tree(home);
        const store = new Store();
        const part = over(store, store, doorOf(home), [wallpaper, motd]);
        const mac = painted(thisMac, part);

        // When - a file sets each there, then takes the block back
        const steps = await carried(part, mac, '{"wallpaper":"blue"}');
        const blocks = await carried(part, mac, '{"motd":"hi"}');
        await store.set(thisMac, 'motd', 'hi');
        const back = await carried(part, mac, '', 'motd');
        const received: unknown[] = [steps, blocks, back, mac.ran, tree(home)];

        // Then - each plan is refused before it is prepared, nothing ran, and every file is the same bytes and mode
        expect(received).toStrictEqual([
            [undefined, 'settings.not-here-yet: wallpaper'],
            [undefined, 'settings.not-here-yet: motd'],
            [undefined, 'settings.not-here-yet: motd'],
            [],
            seen,
        ]);
    });
});
