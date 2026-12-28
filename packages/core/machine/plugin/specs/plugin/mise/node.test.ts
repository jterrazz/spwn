import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { planned } from '../../../contract/documents.ts';

// value: what a plan of the store's Node by mise answers on a fresh machine that holds mise and what is given: its steps,
// or its refusal, and whether apt was asked anything.
async function plannedOn(os: 'linux' | 'macos', ...held: readonly string[]) {
    const file = following({ plugins: '[{"name":"@spwn/node","via":"mise"}]' });
    const dev = inWorld(os, undefined, undefined, file);
    for (const one of ['mise', ...held]) {
        dev.held.add(one);
    }
    const [exit, answer, refusal] = await planOf(dev, '@spwn/node');
    const steps = exit === 0 ? strict(answer, planned).steps : [];
    return {
        apt: dev.ran.some((words) => /\bapt-(?:cache|get)\b/u.test(words)),
        does: steps.map((step) => step.does),
        exit,
        refusal,
    };
}

const why = 'Node needs the libatomic library to start';
const node = 'install node (24.1.0) with mise for @spwn/node';

// invariant: Node 26 starts only where the system has libatomic, which Ubuntu 24.04 does not ship and mise does not bring:
// `node: error while loading shared libraries: libatomic.so.1` (mise 2026.12.15, Node 26.15.1).
describe('node', () => {
    afterEach(settled);

    test('a Linux with apt that lacks the library installs it first, and the step says why', async () => {
        // Given - a fresh Ubuntu

        // When - Node by mise is planned
        const { does, exit } = await plannedOn('linux');

        // Then - once apt's lists are fresh, the library comes before Node, with its reason
        expect(exit).toBe(0);
        expect(does.slice(1)).toStrictEqual([
            `install libatomic1 (1.0) with apt for @spwn/node-libraries: ${why}`,
            node,
        ]);
    });

    test.each([
        ['with apt', []],
        ['without apt', ['no-apt']],
    ])(
        'a Linux %s that has the library installs Node alone and asks apt nothing',
        async (_case, held) => {
            // Given - a Linux whose library another put there
            const library = 'path:/usr/lib/aarch64-linux-gnu/libatomic.so.1';

            // When - Node by mise is planned
            const { apt, does, exit } = await plannedOn('linux', library, ...held);

            // Then - nothing but Node is planned
            expect([exit, apt]).toStrictEqual([0, false]);
            expect(does).toStrictEqual([node]);
        },
    );

    test('a Linux without apt that lacks the library is refused with its name', async () => {
        // Given - a Linux with no apt

        // When - Node by mise is planned
        const { exit, refusal } = await plannedOn('linux', 'no-apt');

        // Then - the refusal names what to install
        expect(exit).not.toBe(0);
        expect(refusal).toContain(`plugins.needed-by-hand: ${why}`);
    });

    test('a Mac installs Node alone', async () => {
        // Given - a fresh Mac

        // When - Node by mise is planned
        const { does, exit } = await plannedOn('macos');

        // Then - no library is planned
        expect(exit).toBe(0);
        expect(does).toStrictEqual([node]);
    });
});
