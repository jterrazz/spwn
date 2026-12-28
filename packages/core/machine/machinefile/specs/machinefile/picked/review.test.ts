import { settled } from '@spwn/test/double';

import { byLeaf } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { machineOf, projectOf, refusedOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { plan } from '../../../contract/documents.ts';

describe('review', () => {
    afterEach(settled);

    test('an empty image phase cannot approve another empty phase', async () => {
        // Given - identical empty plans
        const project = await projectOf({ Machinefile: '' });
        const dev = machineOf('dev', compose(project.files, [], undefined));
        const [, shown] = await dev.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
            '--phase',
            'image',
        );
        const { digest } = strict(shown, plan);

        // Then - only image accepts this review
        const apply = async (phase: string) =>
            await dev.command(
                'machinefile',
                'apply',
                '--on',
                'dev',
                'Machinefile',
                '--phase',
                phase,
                '--seen',
                digest,
                '--yes',
            );
        const other = await apply('boot');
        const same = await apply('image');
        expect([refusedOf(other), same[0], dev.ran]).toStrictEqual([
            `machinefile.plan-changed: ${digest}`,
            0,
            [],
        ]);
    });

    test('argument boundaries invalidate a picked step even when the displayed command stays identical', async () => {
        // Given - the planner changes just its arguments
        const project = await projectOf({ Machinefile: 'sample: hi' });
        let args = ['say', 'a b'];
        const key = defineKey({
            name: 'sample',
            wanted: wire.text(),
            plan: async () => await Promise.resolve([writes('say it', args)]),
        });
        const dev = machineOf('dev', compose(project.files, [key], undefined));
        const [, shown] = await dev.command(
            'machinefile',
            'plan',
            '--on',
            'dev',
            'Machinefile',
            '--only',
            'sample',
        );
        const { digest } = strict(shown, plan);
        args = ['say', 'a', 'b'];

        // Then - no command ran
        const failed = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--only',
            'sample',
            '--seen',
            digest,
            '--yes',
        );
        expect([refusedOf(failed), dev.ran]).toStrictEqual([
            `machinefile.plan-changed: ${digest}`,
            [],
        ]);
    });

    test('a mixed manager map has no single source and each leaf names its parent', async () => {
        // Given - the manager preferences and restrictions come from independent parents
        const project = await projectOf({
            'a.yaml': 'managers: {prefer: [a]}',
            'b.yaml': 'managers: {deny: [b]}',
            Machinefile: 'extends: [a.yaml, b.yaml]',
        });
        const key = byLeaf(
            defineKey({
                name: 'managers',
                wanted: wire.any(),
                plan: async () => await Promise.resolve([]),
            }),
        );
        const dev = machineOf('dev', compose(project.files, [key], undefined));
        const sources = [];
        for (const path of ['managers', 'managers.prefer', 'managers.deny']) {
            const [, answer] = await dev.command(
                'machinefile',
                'explain',
                '--on',
                'dev',
                path,
                '--file',
                'Machinefile',
            );
            sources.push(/"from":"(?<from>[^"]*)"/u.exec(answer)?.groups?.from);
        }

        // Then - only individual leaves claim a single file
        expect(sources).toStrictEqual(['mixed', 'a.yaml', 'b.yaml']);
    });

    test('a file diff includes only recorded removals and never runs them', async () => {
        // Given - a removed item in a previously applied file
        const project = await projectOf({ Machinefile: 'words: [hi]' });
        const dev = machineOf('dev', compose(project.files, [words], undefined));
        const [, shown] = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
        const { digest } = strict(shown, plan);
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
        project.lay('Machinefile', 'words: []');
        const [, answer] = await dev.command(
            'machinefile',
            'diff',
            '--on',
            'dev',
            'Machinefile',
            '--files',
        );

        // Then - the removal is identified separately from normal changes
        expect(exit).toBe(0);
        expect(answer).toContain('"removes":true');
        expect(answer).toContain('take back hi');
        expect(dev.ran).toStrictEqual(['say hi']);
    });

    test('a change to the files written by one selected step needs another review', async () => {
        // Given - identical arguments and words with a changed target
        const project = await projectOf({ Machinefile: 'sample: hi' });
        let path = '.one';
        const key = defineKey({
            name: 'sample',
            wanted: wire.text(),
            plan: async () => await Promise.resolve([writes('say it', ['say', 'hi'], path)]),
        });
        const dev = machineOf('dev', compose(project.files, [key], undefined));
        const [, shown] = await dev.command('machinefile', 'plan', '--on', 'dev', 'Machinefile');
        const { digest } = strict(shown, plan);
        path = '.two';

        // Then - nothing ran against the second file
        const failed = await dev.command(
            'machinefile',
            'apply',
            '--on',
            'dev',
            'Machinefile',
            '--seen',
            digest,
            '--yes',
        );
        expect([refusedOf(failed), dev.ran]).toStrictEqual([
            `machinefile.plan-changed: ${digest}`,
            [],
        ]);
    });
});
