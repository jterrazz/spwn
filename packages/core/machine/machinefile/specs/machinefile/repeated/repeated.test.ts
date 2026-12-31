import { settled } from '@spwn/test/double';

import { witnessOf } from '../../../../../engine/host/told.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Key, Prepared } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import {
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { applied } from '../../../contract/documents.ts';

const copies = 'the install can also replace libtool';
const silent = 'one source of packages did not answer';
const plain = 'a program is using the tool';

// value: a key that carries out its own one step, as the key `plugins` does, and is refused: its plan says a sentence of
// copies, one of a silent source and one of neither, each told by its kind; `starts` is whether the step was started.
function refused(starts: boolean): Key {
    const prepare = async (context: Context): Promise<Prepared> => {
        witnessOf(context)?.replaces(copies);
        witnessOf(context)?.silent(silent);
        return await Promise.resolve({
            carry: async (carrying: Context) => {
                if (starts) {
                    witnessOf(carrying)?.begins();
                }
                return await Promise.resolve([[], new Error('the manager stopped')] as const);
            },
            notices: [copies, silent, plain],
            removes: [],
            steps: [writes('install the tool', ['install', 'tool'])],
        });
    };
    return moving(
        defineKey({ items: (one: string) => [one], name: 'apps', prepare, wanted: wire.text() }),
        prepare,
    );
}

// value: a plan of one step, carried out by its key, whose answer says again a sentence of the plan, then one of its own.
async function repeating(): Promise<Prepared> {
    return await Promise.resolve({
        carry: async () =>
            await Promise.resolve([
                [{ does: 'install the tool', output: '' }],
                undefined,
                [plain, silent],
            ] as const),
        notices: [plain],
        removes: [],
        steps: [writes('install the tool', ['install', 'tool'])],
    });
}

const saying = moving(
    defineKey({
        items: (one: string) => [one],
        name: 'apps',
        prepare: repeating,
        wanted: wire.text(),
    }),
    repeating,
);

// value: the first line of the refusal of an act on a machine that follows a file of that key alone.
async function told(act: string, starts: boolean): Promise<string | undefined> {
    const project = await projectOf({ Machinefile: 'apps: tool\n' });
    const dev = machineOf('dev', compose(project.files, [refused(starts)], undefined));
    const on = ['machinefile', act, '--on', 'dev', '--yes'];
    await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    const seen = shownDigest(refusedOf(await dev.command(...on)));
    return refusedOf(await dev.command(...on, '--seen', seen)).split('\n')[0];
}

// invariant: a refusal is all a person reads, so it repeats what may have been replaced, and nothing else of the plan.
describe('repeated', () => {
    afterEach(settled);

    test.each(['apply', 'update'])(
        'an %s refused at its first step says what that step may have replaced, and no other notice',
        async (act) => {
            // Given - a plan of one step, which says copies, a silent source and a program at work

            // When - the step starts and is refused
            const says = await told(act, true);

            // Then - the refusal holds the sentence of copies alone
            expect(says).toBe(`machinefile.step-failed: dev: apps: the manager stopped; ${copies}`);
        },
    );

    test.each(['apply', 'update'])(
        'an %s refused before any step started repeats no notice',
        async (act) => {
            // Given - the same plan

            // When - it is refused with no step started
            const says = await told(act, false);

            // Then - the refusal holds the failure alone
            expect(says).toBe('machinefile.step-failed: dev: apps: the manager stopped');
        },
    );

    test('a sentence of the plan that the step says again is read once in the answer of the apply', async () => {
        // Given - a key whose step answers with the sentence of its plan and another
        const project = await projectOf({ Machinefile: 'apps: tool\n' });
        const dev = machineOf('dev', compose(project.files, [saying], undefined));
        const on = ['machinefile', 'apply', '--on', 'dev', 'Machinefile', '--yes'];
        const seen = shownDigest(refusedOf(await dev.command(...on)));

        // When - it is applied
        const [, answer] = await dev.command(...on, '--seen', seen);

        // Then - each sentence is there once
        expect(strict(answer, applied).notices).toStrictEqual([
            { key: 'apps', says: plain },
            { key: 'apps', says: silent },
        ]);
    });
});
