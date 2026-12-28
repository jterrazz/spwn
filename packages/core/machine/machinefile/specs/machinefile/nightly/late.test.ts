import { settled } from '@spwn/test/double';

import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { leftOf } from '../../../__tests__/machinefile/listed.ts';
import {
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
} from '../../../__tests__/machinefile/proofs.ts';
import { repository } from '../../../__tests__/machinefile/repository.ts';
import { compose } from '../../../composition.ts';
import { applied } from '../../../contract/documents.ts';

const early = 'the font is left, and why';
const late = 'the tool changed since the plan, and is left';

// value: a key whose update leaves one thing as it is planned, and another it finds changed as it is carried.
const apps = moving(
    defineKey({
        name: 'apps',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
    }),
    async () =>
        await Promise.resolve({
            carry: async () => await Promise.resolve([[], undefined, [late]] as const),
            notices: [early],
            removes: [],
            steps: [writes('move the tool', ['move', 'tool'])],
        }),
);

// value: a machine that follows a file of that key every night at three.
async function followed() {
    const project = await projectOf();
    const part = compose(project.files, [apps], undefined, repository('apps: hi\n'));
    const dev = machineOf('dev', part);
    const hour = ['--nightly', '03:00'];
    await dev.command('machinefile', 'follow', '--on', 'dev', '@studio/dev', ...hour);
    return { dev, part };
}

afterEach(settled);

describe('late', () => {
    // invariant: what an update leaves while it runs is said beside what its plan left, each once.
    test('the morning after a night reads what its plan left, then what its carry left, each once', async () => {
        // Given - a machine that follows the file, and a first beat that waits for the hour
        const { dev, part } = await followed();
        const nightly = part.jobs?.find((one) => one.name === 'nightly');
        await nightly?.run(background(), dev, new Date('2026-12-01T12:00'));

        // When - the night comes
        await nightly?.run(background(), dev, new Date('2026-12-02T03:00'));

        // Then - the listing says both
        const [, listed] = await dev.command('machinefile', 'list', '--on', 'dev');
        expect(leftOf(listed)).toStrictEqual([
            { key: 'apps', says: early },
            { key: 'apps', says: late },
        ]);
    });

    test('an update by hand answers both', async () => {
        // Given - the same machine, and the digest of the update it is shown
        const { dev } = await followed();
        const words = ['machinefile', 'update', '--on', 'dev', '--yes'];
        const shownAt = shownDigest(refusedOf(await dev.command(...words)));

        // When - a person updates it
        const [exit, answered] = await dev.command(...words, '--seen', shownAt);

        // Then - no step ran, and the answer says what each left
        const read = strict(answered, applied);
        expect([exit, read.steps, read.notices]).toStrictEqual([
            0,
            [],
            [
                { key: 'apps', says: early },
                { key: 'apps', says: late },
            ],
        ]);
    });
});
