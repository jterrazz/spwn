import { settled } from '@spwn/test/double';

import { installing } from '../../../__tests__/plugin/asked.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

// value: a tool of the fleet that says the oldest Node it runs on.
const needing = (name: string, oldest: string): string =>
    `kind: plugin\nsummary: 'A tool.'\nprovides: [${name}]\nrequires: ['@spwn/node']\nneeds: { node: '${oldest}' }\napp:\n    install:\n        mise: ${name}\n`;

// value: a Linux with Node by mise and the tools given on it, whose archive holds Node at the version given.
async function linux(archived: string, tools: Readonly<Record<string, string>>) {
    const beside = new Map(
        Object.entries(tools).map(([name, oldest]) => [`@fleet/${name}`, needing(name, oldest)]),
    );
    const dev = inWorld('linux', { beside, store: true });
    dev.held.add('mise');
    dev.held.add('path:/usr/lib/aarch64-linux-gnu/libatomic.so.1');
    dev.archive.set('nodejs', archived);
    const [exit] = await dev.command(...installing('@spwn/node', ...beside.keys()));
    expect(exit).toBe(0);
    return dev;
}

const toApt = ['plugins', 'move', '@spwn/node', '--to', 'apt', '--on', 'dev'];

describe('node', () => {
    afterEach(settled);

    // invariant: a Node is never moved under an installed plugin to one too old to start it: the refusal names each such
    // plugin and both versions, in the plan and in the move, and nothing ran.
    test.each([
        ['planned', ['--plan']],
        ['asked', []],
    ])(
        'a move to an older Node, %s, names the plugins that need a newer one',
        async (_how, word) => {
            // Given - Node by mise, a tool that needs 22, one that needs 20, one that runs on 18, and an archive at 18
            const dev = await linux('18.19.1+dfsg-6ubuntu5', {
                one: '22.0.0',
                three: '18.0.0',
                two: '20.0.0',
            });

            // When - Node is moved to apt
            const [exit, , refusal] = await dev.command(...toApt, ...word);

            // Then - it is refused by name, and Node stays by mise
            expect(exit).toBe(2);
            expect(refusal).toContain(
                'plugins.node-too-old: @fleet/one needs Node 22.0.0 or newer, @fleet/two needs Node 20.0.0 or newer, and the move brings "18.19.1+dfsg-6ubuntu5". Leave @spwn/node where it is, or remove @fleet/one and @fleet/two first',
            );
            expect(refusal).not.toContain('@fleet/three');
            expect([dev.held.has('apt:nodejs'), dev.held.has('mise:node@24.1.0')]).toStrictEqual([
                false,
                true,
            ]);
        },
    );

    test('a package of Node already there is judged as one to come', async () => {
        // Given - a tool that needs 22, and the package of apt already on the machine
        const dev = await linux('18.19.1+dfsg-6ubuntu5', { one: '22.0.0' });
        dev.held.add('apt:nodejs');

        // When - Node is moved to apt
        const [exit, , refusal] = await dev.command(...toApt, '--plan');

        // Then - it is refused the same
        expect([exit, refusal.includes('@fleet/one needs Node 22.0.0 or newer')]).toStrictEqual([
            2,
            true,
        ]);
    });

    test('a move to a Node new enough for each plugin is let in', async () => {
        // Given - a tool that runs on the version of the archive
        const dev = await linux('22.22.1+dfsg-1', { one: '22.0.0' });

        // When - Node is moved to apt
        const [exit, answer] = await dev.command(...toApt, '--plan');

        // Then - the plan says its steps
        expect(exit).toBe(0);
        expect(answer).toContain('nodejs');
    });
});
