import { readFileSync, writeFileSync } from 'node:fs';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import {
    aboutMachines,
    cloned,
    dataOf,
    digestOf,
    doesOf,
    openedOver,
    outcome,
    readBy,
    said,
    started,
    valuesOf,
} from './__setup__/fleet.ts';

// invariant: a guest made again under a name starts from a fresh disk: nothing Spwn placed in the home of the one
// deleted before it, each kept as `home:<path>` among what the guest holds, is there.
function freshDisk(state: string): void {
    const read: unknown = JSON.parse(readFileSync(state, 'utf8'));
    if (typeof read === 'object' && read !== null && 'held' in read && Array.isArray(read.held)) {
        const held: unknown[] = read.held;
        const left = held.filter((one) => typeof one !== 'string' || !one.startsWith('home:'));
        writeFileSync(state, JSON.stringify({ ...read, held: left }));
    }
}

// value: how many plugins a listing's answer holds; -1 for an answer that holds no list.
function plugins(stdout: string): number {
    const read = dataOf(stdout, 'plugins');
    return Array.isArray(read) ? read.length : -1;
}

afterAll(async () => {
    await unmade();
});

describe('recreated', () => {
    // invariant: the values of a machine are its creation's: deleted, they are forgotten, and a machine made again
    // under the same name starts with none, so its plan carries every setting of its file again, the identity
    // @fleet/base gives among them (plan amendment 202, the read of WHOLE-FLEET 8ceb3b3de7).
    test('a machine deleted and made again under the same name plans every setting again: delete, recreate, then the plan of @fleet/linux-dev carries set git-identity', async () => {
        // Given - `dev` applied @fleet/linux-dev through the program, and its timezone set
        const { engine, place, state } = await openedOver('linux');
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
        const journal = await call(place, '{"call":"journal.show","input":{}}');
        freshDisk(state);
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
        expect(journal).toMatch(/"call":"machines.delete"[^}]*"target":"dev"/u);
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

    // invariant: every record kept about a machine is its creation's: deleted, they are all forgotten, and a machine
    // made again under the same name lists no plugin, follows no file it inherited, and plans every step again (plan
    // amendment 206, MF day M1); while it stood, every row the memory kept about it named its creation.
    test('a machine deleted and made again under its name inherits nothing: plugins list empty, follow answers no previous file, the first plan carries every step', async () => {
        // Given - `Dev`, selected by its id `dev`, applied @fleet/linux-dev through the program
        const { engine, place, state } = await openedOver('linux');
        const made = await started(place, 'Dev');
        const clone = cloned(homed());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const followed = said(place, [
            'machinefile',
            'follow',
            '@fleet/linux-dev',
            '--on',
            'dev',
            '--json',
        ]);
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
        const listed = said(place, ['plugins', 'list', '--on', 'dev', '--json']);
        const dumped = said(place, ['memory', 'dump', '--json']);

        // When - `dev` is stopped, deleted, made again under its name and started, follows the file again and plans
        await call(place, '{"call":"machines.stop","input":{"machine":"dev"},"confirmed":true}');
        const deleted = await call(
            place,
            '{"call":"machines.delete","input":{"name":"dev"},"confirmed":true,"typed":"dev"}',
        );
        const journal = await call(place, '{"call":"journal.show","input":{}}');
        freshDisk(state);
        const forgotten = said(place, ['memory', 'dump', '--json']);
        const again = await started(place, 'Dev');
        const relisted = said(place, ['plugins', 'list', '--on', 'dev', '--json']);
        const refollowed = said(place, [
            'machinefile',
            'follow',
            '@fleet/linux-dev',
            '--on',
            'dev',
            '--json',
        ]);
        const replanned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - rows about the first `dev` named its creation and went with it; the new one inherited nothing
        expect(journal).toMatch(/"call":"machinefile.apply"[^}]*"target":"Dev"/u);
        expect(journal).toMatch(/"call":"machines.delete"[^}]*"target":"Dev"/u);
        expect([
            made,
            [added.exit, followed.exit, planned.exit, applied.exit, listed.exit, dumped.exit],
            plugins(listed.stdout) > 0,
            aboutMachines(dumped.stdout).filter((one) => !/^dev@\d{8}T\d{6}Z$/u.test(one.creation)),
            aboutMachines(dumped.stdout).length > 0,
            deleted.startsWith('{"answer"'),
            aboutMachines(forgotten.stdout),
            again,
            [relisted.exit, plugins(relisted.stdout)],
            [outcome(refollowed), dataOf(refollowed.stdout, 'was')],
            outcome(replanned),
            doesOf(replanned.stdout),
            ended,
        ]).toStrictEqual([
            [true, true],
            [0, 0, 0, 0, 0, 0],
            true,
            [],
            true,
            true,
            [],
            [true, true],
            [0, 0],
            [[0, ''], ''],
            [0, ''],
            doesOf(planned.stdout),
            0,
        ]);
    }, 300_000);
});
