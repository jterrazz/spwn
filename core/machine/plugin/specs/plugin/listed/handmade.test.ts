import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { carries, shown } from '../../../contract/documents.ts';
import { installing, removal } from '../__setup__/asked.ts';
import { inWorld } from '../__setup__/store.ts';
import type { World } from '../__setup__/world.adapter.ts';

const quiet = '@spwn/hushlogin';
const shell = '@spwn/zsh';
const hushed = '.hushlogin';
const profile = '.zprofile';

// value: what the list and the page of a plugin each say of it: whether it is there, by what, and what to know of it.
async function toldOf(dev: World, plugin: string) {
    const [, list] = await dev.command('plugins', 'list', '--on', 'dev');
    const [, page] = await dev.command('plugins', 'show', '--on', 'dev', plugin);
    const { notices: said = [], plugins } = strict(list, carries);
    const { added, installed, names, notices = [], way } = strict(page, shown);
    return {
        listed: plugins
            .filter((one) => one.plugin === plugin)
            .map((one) => ({ added: one.added, names: one.names, way: one.way })),
        page: { added, names, way },
        installed,
        notices,
        said: said.filter((one) => one.startsWith(`${plugin}: `)),
    };
}

describe('handmade', () => {
    afterEach(settled);

    test('a placed file is said gone or changed by hand by the list and by its page, and a removal leaves what was changed', async () => {
        // Given - the quiet login installed on three machines, its file untouched, deleted, and written over by hand
        const [kept, gone, edited] = [inWorld('linux'), inWorld('linux'), inWorld('linux')];
        for (const dev of [kept, gone, edited]) {
            await dev.command(...installing(quiet));
        }
        gone.homeFiles.delete(hushed);
        edited.homeFiles.set(hushed, 'mine\n');

        // When - each is listed and shown, the deleted one installed again, and the changed one removed
        const told = await Promise.all(
            [kept, gone, edited].map(async (dev) => await toldOf(dev, quiet)),
        );
        await gone.command(...installing(quiet));
        const again = await toldOf(gone, quiet);
        await edited.command(...removal(quiet));

        // Then - each surface says the same of it with what repairs it, the repair holds, and the person's file stays
        const lost = `${quiet}: its file is gone, ~/.hushlogin. Installing the plugin again places it`;
        const his = `${quiet}: ~/.hushlogin was changed by hand since Spwn placed it, so it is yours and a removal leaves it. To have the plugin's own back, move yours away and install the plugin again`;
        expect(told.map((one) => [one.said, one.notices])).toStrictEqual([
            [[], []],
            [[lost], [lost]],
            [[his], [his]],
        ]);
        expect([again.said, again.notices, gone.homeFiles.has(hushed)]).toStrictEqual([
            [],
            [],
            true,
        ]);
        expect(edited.homeFiles.get(hushed)).toBe('mine\n');
    });

    test('a block taken out or changed by hand is said, and the repair said writes it back', async () => {
        // Given - zsh installed on two machines, its block taken out of the profile of one and changed in the other
        const [gone, edited] = [inWorld('linux'), inWorld('linux')];
        for (const dev of [gone, edited]) {
            await dev.command(...installing(shell));
        }
        const whole = gone.homeFiles.get(profile) ?? '';
        const untouched = await toldOf(edited, shell);
        gone.homeFiles.set(profile, '');
        edited.homeFiles.set(profile, whole.replace(/\n(?=[^\n]*\n$)/u, '\ntrue\n'));

        // When - each is listed and shown, then the first removed and installed again
        const told = await Promise.all([gone, edited].map(async (dev) => await toldOf(dev, shell)));
        await gone.command(...removal(shell));
        await gone.command(...installing(shell));

        // Then - nothing was said before, each says its own after, and the block is back
        expect(untouched.said).toStrictEqual([]);
        expect(told.map((one) => one.said)).toStrictEqual(told.map((one) => [...one.notices]));
        const [first, second] = told.map((one) => one.said.join(''));
        expect(first).toContain('its block is gone from ~/.zprofile');
        expect(second).toContain('its block in ~/.zprofile was changed by hand');
        expect(gone.homeFiles.get(profile)).toBe(whole);
    });

    test('a skill changed by hand is said by the list and by its page', async () => {
        // Given - an agent and a plugin of skills, one of its skills then changed by hand
        const skilled = '@spwn/analyst-skills';
        const dev = inWorld('linux');
        dev.held.add('jq').add('git');
        await dev.command(...installing('@spwn/claude-code'));
        await dev.command(...installing(skilled));
        const mark = [...dev.homeFiles.keys()].find((path) => path.endsWith('/.spwn-skill')) ?? '';
        const place = mark.replace('/.spwn-skill', '');
        dev.homeFiles.set(`${place}/by-hand`, '');

        // When - it is listed and shown
        const told = await toldOf(dev, skilled);

        // Then - both name that skill's folder
        expect(told.said).toHaveLength(1);
        expect(told.said.join('')).toContain(`~/${place} was changed by hand`);
        expect(told.notices).toStrictEqual(told.said);
    });

    test('a plugin with an app whose files are there and no record is told the same by the list and by its page', async () => {
        // Given - a machine whose home holds what zsh placed on another, with no app and no record of it
        const from = inWorld('linux');
        await from.command(...installing(shell));
        const dev = inWorld('linux');
        for (const [path, text] of from.homeFiles) {
            dev.homeFiles.set(path, text);
        }

        // When - it is listed and shown
        const told = await toldOf(dev, shell);

        // Then - both tell it by its files, and the page says its app is not there
        expect(told.listed).toStrictEqual([told.page]);
        expect(told.page.way).toBe('files');
        expect(told.installed).toBe(true);
        expect(told.notices).toStrictEqual([expect.stringContaining('its app is not')]);
    });
});
