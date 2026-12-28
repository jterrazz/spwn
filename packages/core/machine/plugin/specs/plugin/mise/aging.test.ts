import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const plugin = '@fleet/tool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides: [tool]\nrequires: ['@spwn/node']\nneeds: { node: '22.19.0' }\napp:\n    install:\n        brew: tool\n";

// value: a Mac where the tool was installed beside a Node new enough, which its person then changed for the one given,
// and whose copy is behind its manager.
async function aged(node: string, plugins = '[]', manifest = tool) {
    const beside = new Map([[plugin, manifest]]);
    const dev = inWorld('bare macos', { beside, store: true }, undefined, following({ plugins }));
    for (const one of ['brew', 'node:v22.19.0']) {
        dev.held.add(one);
    }
    const [exit, , refusal] = await dev.command(...installing(plugin));
    expect([exit, refusal]).toStrictEqual([0, '']);
    for (const [key, row] of await dev.shelf.rows(background())) {
        dev.shelf.lay(key, row.replace('"version":"1.0"', '"version":"0.9"'));
    }
    dev.held.delete('node:v22.19.0');
    dev.held.add(node);
    return dev;
}

const old = `${plugin} needs Node 22.19.0 or newer, and dev has "18.20.0" at `;

describe('aging', () => {
    afterEach(settled);

    // invariant: an update says a Node too old for what it moves, in its plan and in its answer, and refuses nothing.
    test.each([[[plugin]], [[]]])('an update of %j says a Node too old', async (named) => {
        // Given - a tool on a Node its person took back to an older one
        const dev = await aged('nvm:v18.20.0');

        // When - it is updated, its plan first
        const [exit, plan] = await dev.command(...updating(...named), '--plan');
        const [done, answer, refusal] = await dev.command(...updating(...named));

        // Then - both say it with the way out, and the update went through
        const out = 'Run `nvm install 22.19.0 && nvm alias default 22.19.0` on dev';
        expect([exit, done, refusal]).toStrictEqual([0, 0, '']);
        const both = [plan, answer].map((text) => text.replaceAll(String.raw`\"`, '"'));
        expect(both.map((one) => [one.includes(old), one.includes(out)])).toStrictEqual([
            [true, true],
            [true, true],
        ]);
    });

    // invariant: the update a machine makes at night says it as well, and moves the tool all the same.
    test.each([
        ['nvm:v18.20.0', true],
        ['nvm:v24.1.0', false],
    ])('the update of a night beside %s says a Node too old: %j', async (node, isSaid) => {
        // Given - the tool, named by the file its machine follows, on that Node
        const dev = await aged(node, JSON.stringify([plugin]));
        const key = (dev.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the night plans the update
        const plan = key && (await updatesOf(key)?.(withheld(background()), dev));

        // Then - one step moves the tool, and a Node too old is said with the way out
        const out = 'Run `nvm install 22.19.0 && nvm alias default 22.19.0` on dev';
        const words = plan?.notices ?? [];
        expect(plan?.steps).toHaveLength(1);
        expect(words.map((one) => [one.startsWith(old), one.endsWith(out)])).toStrictEqual(
            isSaid ? [[true, true]] : [],
        );
    });

    test('an update beside a Node new enough says nothing of it', async () => {
        // Given - the same tool on a newer one
        const dev = await aged('nvm:v24.1.0');

        // When - it is updated
        const [exit, answer] = await dev.command(...updating(plugin));

        // Then - no word of Node
        expect(exit).toBe(0);
        expect(strict(answer, changed).steps).toHaveLength(1);
        expect(answer).not.toContain('needs Node');
    });

    // invariant: what the update says never stops it, even where an install of what the tool requires would be refused.
    test.each([
        ['requires it', tool, 'Run `spwn-next plugins install @spwn/node --on dev`'],
        [
            'requires none',
            tool.replace("requires: ['@spwn/node']\n", ''),
            'Open a terminal there and check that `node --version` answers',
        ],
    ])(
        'an update on a machine with no Node left says so and goes on, for a tool that %s',
        async (_, manifest, out) => {
            // Given - the same tool, its Node gone
            const dev = await aged('git', '[]', manifest);

            // When - it is updated
            const [exit, answer, refusal] = await dev.command(...updating(plugin));

            // Then - it moved, and the answer says what to look at
            expect([exit, refusal]).toStrictEqual([0, '']);
            expect(strict(answer, changed).steps).toHaveLength(1);
            expect(answer).toContain(`no shell of dev finds one. ${out}`);
        },
    );
});
