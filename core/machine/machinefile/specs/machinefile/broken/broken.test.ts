import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { echo } from '../../../../../kernel/failure/failure.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import { leftOf } from '../__setup__/listed.ts';
import { fails, machineOf, projectOf } from '../__setup__/proofs.ts';

// value: a time with no offset is this computer's own, as the hour of a nightly update is.
function at(local: string): Date {
    return new Date(local);
}

// value: the beat of the job `nightly` at a time: what ran on the machine, and what the job threw, if anything.
async function beat(
    part: Extension,
    machine: Machine,
    when: Date,
): Promise<readonly [readonly string[], string]> {
    const nightly = (part.jobs ?? []).find((job) => job.name === 'nightly');
    const before = machine.ran.length;
    try {
        await nightly?.run(background(), machine, when);
        return [machine.ran.slice(before), ''];
    } catch (error) {
        return [machine.ran.slice(before), fails(error)];
    }
}

// value: a key that plans one step, `say` what it wants, and whose update fails in the words given.
function brokenBy(words: string): ReturnType<typeof moving> {
    return moving(
        defineKey({
            name: 'broken',
            wanted: wire.text(),
            items: (wanted: string) => [wanted],
            prepare: async (_context, machine, wanted) =>
                await Promise.resolve({
                    carry: async (context) => {
                        const ran = await machine.run(context, 'say', wanted ?? '');
                        return [[{ does: `say ${wanted ?? ''}`, output: ran.output }], undefined];
                    },
                    removes: [],
                    steps: [writes(`say ${wanted ?? ''}`, ['say', wanted ?? ''])],
                }),
        }),
        async () => await Promise.reject(new Error(words)),
    );
}

// value: the morning's listing of a machine that follows a file of the key given, with an hour, after its night.
async function morningAfter(
    key: ReturnType<typeof moving>,
): Promise<readonly [readonly string[], string, unknown]> {
    const project = await projectOf({ Machinefile: 'broken: hello\n' });
    const part = compose(project.files, [key], undefined);
    const dev = machineOf('dev', part);
    await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile', '--nightly', '03:00');
    await beat(part, dev, at('2026-12-01T12:00'));
    const [ran, thrown] = await beat(part, dev, at('2026-12-02T03:00'));
    const [, morning] = await dev.command('machinefile', 'list', '--on', 'dev');
    return [ran, thrown, leftOf(morning)];
}

describe('broken', () => {
    afterEach(settled);

    test('a failed update stops the night and the listing explains why', async () => {
        // Given - a machine that follows a file whose key plans one step, and whose update cannot be read, with an hour
        const broken = brokenBy('the archive could not be read');

        // When - the night comes, then the machine is listed in the morning
        const [ran, thrown, left] = await morningAfter(broken);

        // Then - the plan waited, the failure was thrown, and the failure is said the next morning
        expect(ran).toStrictEqual([]);
        expect(thrown).toContain('machinefile.key-refused');
        expect(left).toStrictEqual([
            {
                key: '',
                says: 'the update of what is installed failed, so nothing else ran: the owner of the key did not accept what the file declares under it (broken: the archive could not be read); run `spwn-next machinefile update --on dev` by day to try it again',
            },
        ]);
    });

    // invariant: the morning says the failure of the night's update by its code then its words, cut to `echo`
    // characters, so an update that fails in a megabyte of words leaves a sentence of a few thousand.
    test("the failure the morning says of the night's update is its code and its words, cut", async () => {
        // Given - a key whose update fails in words far past what a failure echoes
        const broken = brokenBy('x'.repeat(echo + 100));

        // When - the night comes, then the machine is listed in the morning
        const [ran, thrown, left] = await morningAfter(broken);

        // Then - the plan waited, and the words said end cut, after the code of the failure
        expect(ran).toStrictEqual([]);
        expect(thrown).toContain('machinefile.key-refused');
        expect(left).toStrictEqual([
            {
                key: '',
                says: `the update of what is installed failed, so nothing else ran: the owner of the key did not accept what the file declares under it (${`broken: ${'x'.repeat(echo + 100)}`.slice(0, echo)}…); run \`spwn-next machinefile update --on dev\` by day to try it again`,
            },
        ]);
    });

    test('a failed transfer keeps the pending work and the failure visible together', async () => {
        // Given - the update prepared a move and left a separate item for daytime
        const base = defineKey({
            name: 'broken',
            wanted: wire.text(),
            items: (wanted: string) => [wanted],
            prepare: async () => await Promise.resolve({ steps: [], removes: [] }),
        });
        const key = moving(
            base,
            async () =>
                await Promise.resolve({
                    notices: ['review the pending package'],
                    steps: [writes('move the installed tool', ['move'])],
                    removes: [],
                    carry: async () =>
                        await Promise.resolve([[], new Error('transfer failed')] as const),
                }),
        );

        // Then - the beat fails and both reasons survive until morning
        const [ran, thrown, left] = await morningAfter(key);
        expect(ran).toStrictEqual([]);
        expect(thrown).toContain('machinefile.step-failed');
        expect(JSON.stringify(left)).toContain('review the pending package');
        expect(JSON.stringify(left)).toContain('transfer failed');
    });
});
