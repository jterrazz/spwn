import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { Key } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { fails, machineOf, projectOf, words } from '../__setup__/proofs.ts';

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

describe('night', () => {
    afterEach(settled);

    test.each([
        ['Machinefile', 'a'.repeat(40), []],
        ['dev', '', []],
        ['@studio/dev', '', []],
        ['@studio/dev', 'invalid', []],
        ['@studio/dev', 'a'.repeat(40), ['say hello']],
    ] as const)(
        'only a verified repository runs new work for %s at %s',
        async (file, pin, expected) => {
            // Given - the project inherits a pinned base and the Library supplies its own provenance
            const project = await projectOf({ Machinefile: 'extends: "@studio/base"\n' });
            const raw = new TextEncoder().encode('kind: machinefile\nwords: [hello]\n');
            const part = compose(
                project.files,
                [words],
                undefined,
                async () => await Promise.resolve([raw, true, pin] as const),
            );
            const dev = machineOf('dev', part);
            const [exit] = await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                file,
                '--nightly',
                '03:00',
            );
            expect(exit).toBe(0);
            await beat(part, dev, new Date('2026-12-01T12:00'));

            // Then - spelling or a shared parent alone cannot authorize an apply
            const ran = await beat(part, dev, new Date('2026-12-02T03:00'));
            expect(ran).toStrictEqual([expected, '']);
        },
    );

    test('an ordinary update cannot smuggle an uninstalled item into a local night', async () => {
        // Given - an extension repeats its install plan as an update, with no install record
        const project = await projectOf({ Machinefile: 'words: [hello]\n' });
        const part = compose(project.files, [new Key(words, { update: words.plan })], undefined);
        const dev = machineOf('dev', part);
        await dev.command(
            'machinefile',
            'follow',
            '--on',
            'dev',
            'Machinefile',
            '--nightly',
            '03:00',
        );
        await beat(part, dev, new Date('2026-12-01T12:00'));

        // Then - it needs a daytime review
        const ran = await beat(part, dev, new Date('2026-12-02T03:00'));
        expect(ran).toStrictEqual([[], '']);
    });
});
