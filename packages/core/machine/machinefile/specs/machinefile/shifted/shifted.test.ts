import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import type { Library } from '../../../composition.ts';
import { plan } from '../../../contract/documents.ts';

const encoder = new TextEncoder();

// value: a Library over the files it holds by their names, which a proof changes as `sources update` moves one.
function libraryOf(held: ReadonlyMap<string, string>): Library {
    return async (_context, name) => {
        const raw = held.get(name);
        return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
    };
}

describe('shifted', () => {
    afterEach(settled);

    // invariant: the machine is read with the engine's turn lent, so another act may move the file meanwhile: what was read
    // of the old one runs nothing, whatever plan was shown.
    test('a shared source that moves while an apply reads the machine runs nothing', async () => {
        // Given - dev following `@studio/dev`, its plan shown, and a key whose reading of the machine moves the source
        const project = await projectOf();
        const held = new Map([
            [
                '@studio/dev',
                "kind: machinefile\nsummary: 'Dev.'\nextends: '@studio/base'\ngreeting: hello\n",
            ],
            ['@studio/base', "kind: machinefile\nsummary: 'Base.'\nwords: [base]\n"],
        ]);
        const moving = { now: false };
        const slow = defineKey({
            name: 'greeting',
            plan: async (_context, _machine, wanted) => {
                if (moving.now) {
                    held.set(
                        '@studio/base',
                        "kind: machinefile\nsummary: 'Base.'\nwords: [there]\n",
                    );
                }
                return await Promise.resolve([writes(`say ${wanted ?? ''}`, ['say', 'hello'])]);
            },
            wanted: wire.text(),
        });
        const dev = machineOf(
            'dev',
            compose(project.files, [slow, words], undefined, libraryOf(held)),
        );
        await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev');
        const [, shown] = await dev.command('machinefile', 'plan', '--on', 'dev');
        const seen = strict(shown, plan).digest;

        // When - the plan shown is applied
        moving.now = true;
        const [exit, , refused] = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            seen,
            '--yes',
        );

        // Then - it was refused as a plan that changed, with nothing run
        expect([exit, refused.startsWith('machinefile.plan-changed'), dev.ran]).toStrictEqual([
            2,
            true,
            [],
        ]);
    });
});
