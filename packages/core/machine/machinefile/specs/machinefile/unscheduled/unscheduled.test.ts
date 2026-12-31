import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { plan, validation } from '../../../contract/documents.ts';

const said =
    '`update-at` does nothing now, so you can delete it: a machine changes only when you apply its file';

// value: a machine over a file of that text, beside a parent that holds the key, and the part it runs.
async function filed(text: string) {
    const project = await projectOf({
        'base.yaml': "update-at: '03:00'\n",
        Machinefile: `${text}\n`,
    });
    const part = compose(project.files, [words], undefined);
    return { dev: machineOf('dev', part), part };
}

describe('unscheduled', () => {
    afterEach(settled);

    // invariant: a file written for an engine that applied files at night stays a valid file: any value its key ever
    // held is accepted, does nothing, and is said to do nothing.
    test.each([
        "update-at: '03:00'",
        'update-at: never',
        "update-at: '3'",
        'update-at: 300',
        'update-at: false',
        'update-at:',
        'extends: base.yaml',
    ])(
        'a file that still says %s is valid, says so, and plans and applies by hand',
        async (line) => {
            // Given - a file that holds the key beside a word
            const { dev } = await filed(`${line}\nwords: [hello]`);

            // When - it is validated, planned, then applied by the plan that was read
            const [checked, judged] = await dev.command(
                'machinefile',
                'validate',
                '--on',
                'dev',
                'Machinefile',
            );
            const [, planned] = await dev.command(
                'machinefile',
                'plan',
                '--on',
                'dev',
                'Machinefile',
            );
            const { digest, steps } = strict(planned, plan);
            const [exit] = await dev.command(
                'machinefile',
                'apply',
                '--on',
                'dev',
                'Machinefile',
                '--seen',
                digest,
                '--yes',
            );

            // Then - one sentence says that the key does nothing, and the word alone was planned and said
            expect([checked, strict(judged, validation).files]).toStrictEqual([
                0,
                [{ file: 'Machinefile', notices: [said], refused: [] }],
            ]);
            expect(steps.map((step) => step.does)).toStrictEqual(['say hello']);
            expect([exit, dev.ran]).toStrictEqual([0, ['say hello']]);
        },
    );

    test('a file without the key says nothing of it', async () => {
        // Given - a file of one word
        const { dev } = await filed('words: [hello]');

        // When - it is validated
        const [, judged] = await dev.command(
            'machinefile',
            'validate',
            '--on',
            'dev',
            'Machinefile',
        );

        // Then - it has no notice
        expect(strict(judged, validation).files).toStrictEqual([
            { file: 'Machinefile', refused: [] },
        ]);
    });

    test('an hour an earlier Spwn stored beside a followed file is ignored, and the file is still followed', async () => {
        // Given - a machine whose memory holds a followed file with the hour of its nights
        const { dev, part } = await filed('words: [hello]');
        await dev.remember(background(), 'follows', '{"file":"Machinefile","nightly":"03:00"}');

        // When - its files are listed, then the followed file is planned with no name given
        const [listed, answered] = await dev.command('machinefile', 'list', '--on', 'dev');
        const [exit, planned] = await dev.command('machinefile', 'plan', '--on', 'dev');

        // Then - the file is there with no hour, it plans, and the part has no work of its own to run
        expect([listed, exit, strict(planned, plan).steps.length]).toStrictEqual([0, 0, 1]);
        expect(answered).toContain('"file":"Machinefile"');
        expect(answered).not.toContain('nightly');
        expect(part.jobs).toBeUndefined();
    });
});
