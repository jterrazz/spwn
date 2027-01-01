import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { uncovered } from '../../../machine/machinefile/internal/domain/covering.ts';
import type { Held } from '../../../machine/machinefile/internal/domain/covering.ts';
import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview, written } from './__setup__/pressing.ts';
import type { Pressing } from './__setup__/pressing.ts';

afterEach(settled);

// value: a step of a plugin, `kit` unless named, that asks apt for `tool` at a version.
const asks = (version: string, plugin = 'kit'): Held => ({
    asked: { name: 'tool', version, way: 'apt' },
    does: `install tool (${version}) with apt for ${plugin}`,
    key: 'plugins',
    plugin,
    run: ['apt-get', 'install', `tool=${version}`],
});

// value: a step of a key that no plugin brings.
const greets: Held = { does: 'say hello', key: 'greeting', run: ['say', 'hello'] };

function kindOf(seen: readonly Held[], real: readonly Held[]): readonly (readonly string[])[] {
    return uncovered(seen, real, 'chosen').strange.map((one) => [one.kind, one.about]);
}

// value: each way the file brings the plugin `twin`, which asks apt for the name `tool` asks, already previewed.
const brings: readonly (readonly [string, (pressed: Pressing) => void])[] = [
    [
        'named in the file',
        ({ on }) => {
            lay(join(on.project, file), written.replace('[setup]', '[setup, twin]'));
        },
    ],
    [
        'brought by the pack',
        ({ shelf }) => {
            shelf.pack.set('kit', "kind: pack\nsummary: 'A kit.'\nplugins: [tool, twin]\n");
        },
    ],
];

const gives = (scope: string, machine: string): Held => ({
    does: `${machine} may use`,
    key: 'spwn',
    run: ['record', 'scopes', scope, machine],
});

const protects = (machine: string): Held => ({
    does: `${machine} is protected`,
    key: 'protected',
    run: ['record', 'protected', 'true', machine],
});

describe('changes', () => {
    afterEach(released);

    test('a scope and a protection the preview showed are covered by the press that read them', async () => {
        // Given - a file with a scope and a protection, and a machine made with its preview
        const { on } = await pressing();
        lay(
            join(on.project, file),
            `${written}spwn:\n    scopes: [machines:use]\nprotected: true\n`,
        );
        const { digest } = await preview(on);
        await create(on, digest);

        // When - its plan is held to the preview
        const said = await covered(on, digest);

        // Then - nothing differs, and another word than the one of that press covers neither
        expect([said.covered, said.changes]).toStrictEqual([true, []]);
        await expect(covered(on, digest, 'dev', 'theirs')).resolves.toMatchObject({
            covered: false,
        });
    });

    test('a scope wider than the one the preview showed is never covered', () => {
        // Given - what a machine is given, as a preview names it and as a plan does
        const [named, planned] = [gives('machines:use', ''), gives('machines:use', 'dev')];

        // Then - the same scope is no difference, and a wider one is
        expect([
            kindOf([named], [planned]),
            kindOf([named], [gives('machines:manage', 'dev')]),
        ]).toStrictEqual([[], [['added', 'spwn']]]);
    });

    test('what Spwn records is covered only in the order the preview showed it', () => {
        // Given - a scope then a protection, as a preview names them and as two plans do
        const seen = [gives('machines:use', ''), protects('')];
        const [scope, protection] = [gives('machines:use', 'dev'), protects('dev')];

        // Then - the same order differs in nothing, and the other one does
        expect(kindOf(seen, [scope, protection])).toStrictEqual([]);
        expect(kindOf(seen, [protection, scope])).toHaveLength(1);
    });

    // invariant: who shows a difference reads no sentence: each one says its kind and what it is about, and its sentence
    // is the very one of `differences`, at the same place.
    test('each difference says its kind and the plugin, the source or the machine it is about', async () => {
        // Given - a machine made with a preview, then a script changed and a pack that brings one more plugin
        const { on, shelf } = await pressing();
        const { digest } = await preview(on);
        await create(on, digest);
        const before = shelf.plugin.get('setup') ?? '';
        shelf.plugin.set('setup', before.replace('setup.tgz -o', 'other.tgz -o'));
        shelf.pack.set('kit', "kind: pack\nsummary: 'A kit.'\nplugins: [tool, asked]\n");

        // When - its plan is held to the preview, by a word that is not its own
        const said = await covered(on, digest, 'dev', 'theirs');

        // Then - each is told by what it is about, in the order of the sentences
        const kinds = said.changes.map((one) => [one.kind, one.key, one.about]);
        expect(kinds).toContainEqual(['press', '', 'dev']);
        expect(kinds).toContainEqual(['source', '', 'kit']);
        expect(kinds).toContainEqual(['added', 'packs', 'asked']);
        expect(kinds).toContainEqual(['command', 'plugins', 'setup']);
        expect(said.changes.map((one) => one.says)).toStrictEqual([...said.differences]);
    });

    test('a step that differs by its version alone is not one whose command changed', () => {
        // Given - a step previewed at a version, and what a plan may hold in its place
        const [first, second] = [asks('1.0'), asks('2.0')];

        // Then - a version, a command, a step of its own, one out of its order, each about its plugin or its key
        expect([
            kindOf([first], [second]),
            kindOf([first], [{ ...second, root: true }]),
            kindOf([first], [first, greets]),
            kindOf([first, greets], [greets, first]),
        ]).toStrictEqual([
            [['version', 'kit']],
            [['command', 'kit']],
            [['added', 'greeting']],
            [['order', 'kit']],
        ]);
    });

    test('a step added beside a previewed one that is still there, or by another plugin, is added and never a change', () => {
        // Given - a step previewed at a version, the same asked at others, and by a plugin the preview did not show
        const [first, second, third] = [asks('1.0'), asks('2.0'), asks('3.0')];
        const twin = asks('2.0', 'twin');

        // Then - added after or before the one still there, by the other plugin, and past the one previewed step
        expect([
            kindOf([first], [first, second]),
            kindOf([first], [second, first]),
            kindOf([first], [twin]),
            kindOf([first], [asks('1.0', 'twin')]),
            kindOf([first], [second, third]),
            kindOf([first], [first, first]),
            kindOf([first, greets], [second, greets, first]),
        ]).toStrictEqual([
            [['added', 'kit']],
            [['added', 'kit']],
            [['added', 'twin']],
            [['added', 'twin']],
            [
                ['version', 'kit'],
                ['added', 'kit'],
            ],
            [['added', 'kit']],
            [
                ['added', 'kit'],
                ['order', 'kit'],
            ],
        ]);
    });

    test.each(brings)(
        'a plugin that asks for a name already previewed is added, %s',
        async (_way, bring) => {
            // Given - a machine made with a preview, then a plugin that asks apt for the name `tool` asks
            const pressed = await pressing();
            const { digest } = await preview(pressed.on);
            await create(pressed.on, digest);
            pressed.shelf.plugin.set(
                'twin',
                "kind: plugin\nsummary: 'Its twin.'\napp:\n    install:\n        apt: [tool]\n",
            );
            bring(pressed);

            // When - its plan is held to the preview
            const said = await covered(pressed.on, digest);
            const kinds = said.changes
                .filter((one) => one.about === 'twin')
                .map((one) => one.kind)
                .toSorted();

            // Then - its source is new and its step is added, neither told as a step that changed
            expect(kinds).toStrictEqual(['added', 'source']);
        },
    );
});
