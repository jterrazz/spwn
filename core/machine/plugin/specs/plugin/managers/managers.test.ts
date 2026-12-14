import { settled } from '@spwn/test/double';

import type { Declared } from '../../../internal/application/followed.ts';
import { following, inWorld, planOf } from '../__setup__/store.ts';

describe('managers', () => {
    afterEach(settled);

    // invariant: `prefer` and `deny`, the keys ADR-030 moved under `managers`, are refused whatever they hold, by the
    // words of the key to write instead, and nothing of them is read.
    test('a Machinefile that writes prefer or deny is refused with the key that replaces it', () => {
        // Given - an Ubuntu of the world, and the keys its brick gives
        const dev = inWorld('linux', { beside: new Map(), store: true });
        const keys = dev.part.keys ?? [];

        // When - each retired key is handed a document
        const said = ['prefer', 'deny'].map(
            (name) => keys.find((one) => one.name === name)?.accepts?.('["uv"]')?.message,
        );

        // Then - each is refused, naming `managers`
        expect(said).toStrictEqual([
            '`prefer` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { prefer: [...] }` (ADR-030)',
            '`deny` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { deny: [...] }` (ADR-030)',
        ]);
    });

    // invariant: a command typed by hand on a machine whose followed file still writes `prefer` or `deny`, whatever
    // under them, a list or a map, is refused by the words of `managers`, and nothing of the policy is read.
    test('a plugin planned or installed by hand under a file that writes prefer or deny is refused naming managers', async () => {
        // Given - one Ubuntu following a file with `prefer: [uv]`, one following a file with `deny: {}`
        const tool = "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n";
        const beside = new Map([['@fleet/tool', tool]]);
        const listed = inWorld(
            'linux',
            { beside, store: true },
            new Map(),
            following({ prefer: '["uv"]' }),
        );
        const mapped = inWorld(
            'linux',
            { beside, store: true },
            new Map(),
            following({ deny: '{}' }),
        );

        // When - the tool is planned on the first, installed on the second
        const planned = await planOf(listed, '@fleet/tool');
        const installed = await mapped.command(
            'plugins',
            'install',
            '--on',
            'dev',
            '@fleet/tool',
            '--confirm',
            '@fleet/tool',
        );

        // Then - each is refused, naming the key to write, and nothing was installed
        expect([planned[0], installed[0]]).not.toContain(0);
        expect(planned[2]).toContain(
            'plugins.retired-key: prefer: `prefer` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { prefer: [...] }` (ADR-030)',
        );
        expect(installed[2]).toContain(
            'plugins.retired-key: deny: `deny` is no key of a Machinefile now: the policy over managers is written under `managers:`, `managers: { deny: [...] }` (ADR-030)',
        );
        expect(mapped.held.has('tool')).toBe(false);
    });

    // invariant: a command typed by hand on a machine that follows a file reads `managers` by its leaves, so the chain
    // gives each of `prefer` and `deny` from the nearest file that writes it, as a plan of the file reads them; every
    // other key it reads is read as written.
    test('the brick asks the followed file for managers by its leaves, and for every other key whole', async () => {
        // Given - an Ubuntu of the world following a file, whose reader notes how each key is asked
        const asked: [string, boolean][] = [];
        const declared: Declared = async (_context, _machine, key, leaves = false) => {
            asked.push([key, leaves]);
            return await Promise.resolve(['Machinefile', '', true] as const);
        };
        const tool = "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n";
        const dev = inWorld(
            'linux',
            { beside: new Map([['@fleet/tool', tool]]), store: true },
            new Map(),
            declared,
        );

        // When - a plugin is planned by hand
        await planOf(dev, '@fleet/tool');

        // Then - managers was asked by its leaves, each other key whole
        expect(Object.fromEntries(asked)).toStrictEqual({
            accounts: false,
            deny: false,
            managers: true,
            packs: false,
            plugins: false,
            prefer: false,
        });
    });
});
