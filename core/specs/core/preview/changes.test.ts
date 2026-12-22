import { settled } from '@spwn/test/double';

import { uncovered } from '../../../machine/machinefile/internal/domain/covering.ts';
import type { Held } from '../../../machine/machinefile/internal/domain/covering.ts';
import { covered, create, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

// value: a step of the plugin `kit` that asks apt for `tool` at a version.
const asks = (version: string): Held => ({
    asked: { name: 'tool', version, way: 'apt' },
    does: `install tool (${version}) with apt for kit`,
    key: 'plugins',
    plugin: 'kit',
    run: ['apt-get', 'install', `tool=${version}`],
});

// value: a step of a key that no plugin brings.
const greets: Held = { does: 'say hello', key: 'greeting', run: ['say', 'hello'] };

function kindOf(seen: readonly Held[], real: readonly Held[]): readonly (readonly string[])[] {
    return uncovered(seen, real, 'chosen').strange.map((one) => [one.kind, one.about]);
}

describe('changes', () => {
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
        expect(kinds).toContainEqual(['added', 'plugins', 'asked']);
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
});
