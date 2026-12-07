import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import {
    cloned,
    digestOf,
    openedOver,
    outcome,
    readBy,
    said,
    started,
    valuesOf,
} from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

describe('recreated', () => {
    // invariant: the values of a machine are its creation's: deleted, they are forgotten, and a machine made again
    // under the same name starts with none, so its plan carries every setting of its file again, the identity
    // @fleet/base gives among them (plan amendment 202, the read of WHOLE-FLEET 8ceb3b3de7).
    test('a machine deleted and made again under the same name plans every setting again: delete, recreate, then the plan of @fleet/linux-dev carries set git-identity', async () => {
        // Given - `dev` applied @fleet/linux-dev through the program, and its timezone set
        const { engine, place } = await openedOver('linux');
        const made = await started(place);
        const clone = cloned(homed());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const followed = said(place, ['machinefile', 'follow', '@fleet/linux-dev', '--on', 'dev']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const applied = said(place, [
            'machinefile',
            'apply',
            '--on',
            'dev',
            '--seen',
            digestOf(planned.stdout),
            '--yes',
            '--json',
        ]);
        const set = said(place, ['settings', 'set', 'timezone', 'utc', '--on', 'dev']);
        const kept = valuesOf(place);

        // When - `dev` is stopped, deleted, made again under its name and started, then follows the file again
        const stopped = await call(
            place,
            '{"call":"machines.stop","input":{"machine":"dev"},"confirmed":true}',
        );
        const deleted = await call(
            place,
            '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
        );
        const forgottenThen = valuesOf(place);
        const again = await started(place);
        const refollowed = said(place, [
            'machinefile',
            'follow',
            '@fleet/linux-dev',
            '--on',
            'dev',
        ]);
        const shown = said(place, ['settings', 'show', 'timezone', '--on', 'dev', '--json']);
        const replanned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the first `dev` kept its values until deleted, the new one holds none, and its plan sets the identity
        expect([
            made,
            [added.exit, followed.exit, planned.exit, applied.exit, set.exit],
            readBy(applied.stdout, ['set git-identity to ']),
            kept,
            stopped.startsWith('{"answer"'),
            deleted.startsWith('{"answer"'),
            forgottenThen,
            again,
            outcome(refollowed),
            shown.exit === 0
                ? 'set'
                : `${shown.stderr}${shown.stdout}`.includes('settings.not-set'),
            outcome(replanned),
            readBy(replanned.stdout, ['set git-identity to ']),
            ended,
        ]).toStrictEqual([
            [true, true],
            [0, 0, 0, 0, 0],
            ['set git-identity to '],
            ['dev@<made>.json'],
            true,
            true,
            [],
            [true, true],
            [0, ''],
            true,
            [0, ''],
            ['set git-identity to '],
            0,
        ]);
    }, 300_000);
});
