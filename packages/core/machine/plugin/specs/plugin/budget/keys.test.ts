import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/__tests__/extensiontest/spoken.ts';
import { withDocuments } from '../../../../../extension/filed.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../../kernel/confirmation/sharing.ts';
import { count } from '../../../__tests__/plugin/budget/big.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const plugin = (name: string): string =>
    `kind: plugin\nsummary: 'One.'\napp: { install: { apt: [${name}] } }\n`;

// value: an Ubuntu asked by a file for one plugin of its own and another of its pack, both behind apt, with how many
// commands it was already running when it was asked each.
function ubuntu() {
    const beside = new Map([
        ['@two/own', plugin('deb-own')],
        ['@two/packed', plugin('deb-packed')],
    ]);
    const pack = "kind: pack\nsummary: 'One.'\nplugins: ['@two/packed']\n";
    const dev = inWorld('linux', { beside, store: false }, new Map([['@two/pack', pack]]));
    const { run } = dev;
    const beganBeside: string[] = [];
    let now = 0;
    Object.defineProperty(dev, 'run', {
        value: async (...given: Parameters<typeof run>) => {
            if (now > 0) {
                beganBeside.push(wordsOf(given).join(' '));
            }
            now += 1;
            await Promise.resolve();
            try {
                return await run(...given);
            } finally {
                now -= 1;
            }
        },
    });
    return { beganBeside, dev };
}

// invariant: the first plan of a role asks a guest nothing twice, and never one question after another that it could
// have asked with it: each wait is one a person spends before they can say yes (2026-12-24).
describe('keys', () => {
    afterEach(settled);

    test('both keys of a file ask apt for their names once, and read what the guest holds beside its lists', async () => {
        // Given - an Ubuntu, and a file of one plugin and one pack
        const { beganBeside, dev } = ubuntu();
        const documents = new Map([
            ['plugins', '["@two/own"]'],
            ['packs', '["@two/pack"]'],
        ]);

        // When - both keys are planned as one plan
        const steps = await asOne(background(), async (context) => {
            const does: string[] = [];
            for (const [name, document] of documents) {
                const key = (dev.part.keys ?? []).find((one) => one.name === name);
                const plan = await key?.prepare?.(
                    withDocuments(context, documents),
                    dev,
                    document,
                    [],
                );
                does.push(...(plan?.steps ?? []).map((step) => step.does()));
            }
            return does;
        });

        // Then - each key plans its own package, apt was asked for both at once, and the copies held beside the lists
        expect(steps.filter((one) => one.startsWith('install'))).toStrictEqual([
            'install deb-own (1.0) with apt for @two/own',
            'install deb-packed (1.0) with apt for @two/packed',
        ]);
        expect(count(dev.ran, 'apt-cache')).toBe(1);
        expect(beganBeside.map((line) => line.split(' ')[0])).toStrictEqual(['dpkg-query']);
    });
});
