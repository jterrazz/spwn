import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import {
    admin,
    chores,
    fails,
    greeting,
    machineOf,
    projectOf,
    refusedOf,
    words,
} from '../__setup__/proofs.ts';
import { Held } from '../__setup__/root.adapter.ts';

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

describe('nightly', () => {
    afterEach(settled);

    test('testTheNightlyUpdateTakesEachNightOnceAtABeat: setting the hour runs nothing, each night runs once, missed nights once', async () => {
        // Given - a machine that follows no file yet
        const project = await projectOf({ Machinefile: 'words: [hello]\n' });
        const part = compose(project.files, [words], undefined);
        const dev = machineOf('dev', part);
        const unfollowed = await beat(part, dev, at('2026-12-01T03:30'));

        // When - it follows the file with an hour, then beats come, then the hour is stopped and a beat comes
        const followed = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'Machinefile',
                '--nightly',
                '03:00',
            ),
        );
        const beats = [];
        for (const when of [
            '2026-12-01T15:00',
            '2026-12-02T02:59',
            '2026-12-02T03:00',
            '2026-12-02T03:30',
            '2026-12-05T10:00',
            '2026-12-05T11:00',
        ]) {
            beats.push(await beat(part, dev, at(when)));
        }
        const stopped = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'Machinefile',
                '--no-nightly',
            ),
        );
        const after = await beat(part, dev, at('2026-12-07T04:00'));

        // Then - the plan of the file ran at the night that came and at the first beat after nights were missed alone
        expect([unfollowed, followed, stopped, after]).toStrictEqual([[[], ''], '', '', [[], '']]);
        expect(beats).toStrictEqual([
            [[], ''],
            [[], ''],
            [['say hello'], ''],
            [[], ''],
            [['say hello'], ''],
            [[], ''],
        ]);
    });

    test('testANightThatFailsIsNotRunAgain: a night is written before it runs', async () => {
        // Given - a machine that follows a file whose step fails, with an hour
        const project = await projectOf({ Machinefile: 'chores: shout\n' });
        const part = compose(project.files, [chores], undefined);
        const dev = machineOf('dev', part);
        const followed = refusedOf(
            await dev.command(
                'machinefile',
                'follow',
                '--on',
                'dev',
                'Machinefile',
                '--nightly',
                '03:00',
            ),
        );

        // When - beats come through two nights
        const ran = [];
        for (const when of [
            '2026-12-01T12:00',
            '2026-12-02T03:00',
            '2026-12-02T03:30',
            '2026-12-02T09:00',
            '2026-12-03T03:00',
        ]) {
            const [said] = await beat(part, dev, at(when));
            ran.push(said);
        }

        // Then - the night that failed is not run again, and the next night runs as any other
        expect([followed, ran]).toStrictEqual(['', [[], ['say shout'], [], [], ['say shout']]]);
    });

    test('testANightWithAnAdminStepRunsNothing: nobody is there to give the rights', async () => {
        // Given - a machine that follows a file with an admin step, with an hour
        const project = await projectOf({ Machinefile: 'greeting: hello\nadmin: git\n' });
        const root = new Held();
        const part = compose(project.files, [greeting, admin], root.port);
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

        // When - the night comes
        await beat(part, dev, at('2026-12-01T12:00'));
        const [ran, refused] = await beat(part, dev, at('2026-12-02T03:00'));

        // Then - it is refused, nothing ran and no right was asked
        expect([
            ran,
            refused.startsWith('machinefile.night-refused: Machinefile on dev'),
            root.asked,
        ]).toStrictEqual([[], true, []]);
    });
});
