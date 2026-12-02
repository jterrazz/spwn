import { held } from '../../../../../kernel/failure/failure.ts';
import { guest } from '../../../composition.ts';
import { notMade, rootRefused } from '../../../contract/errors.ts';
import { admin, command, context, GuestRun } from '../../__setup__/plan.ts';
import { code, thrown } from '../../__setup__/runner.adapter.ts';

describe('guest', () => {
    test('testAGuestSpwnMadeRunsAsRootBySudoNAskingNothing', async () => {
        // Given - a guest Spwn made, and a plan of one admin step
        const run = new GuestRun();

        // When - it is authorized, its step runs, another command is tried, it ends, and its step is tried again
        const authorized = await guest('dev', true, run.run).authorize(context, [
            admin('install git', 'apt-get', 'install', '-y', 'git'),
        ]);
        const asked = run.ran.length;
        const ran = await authorized.run(context, command('apt-get', 'install', '-y', 'git'));
        const other = await code(
            async () => await authorized.run(context, command('apt-get', 'remove', '-y', 'git')),
        );
        await authorized.end(context);
        const afterEnd = await code(
            async () => await authorized.run(context, command('apt-get', 'install', '-y', 'git')),
        );

        // Then - nothing ran to authorize it, its step ran behind `sudo -n --`, and the rest was refused
        expect([asked, ran.output, other, afterEnd]).toStrictEqual([
            0,
            'done',
            rootRefused.code,
            rootRefused.code,
        ]);
        expect(run.ran).toStrictEqual([['sudo', '-n', '--', 'apt-get', 'install', '-y', 'git']]);
    });

    test('testAGuestSpwnDidNotMakeIsRefusedAndNothingRuns', async () => {
        // Given - a guest whose record does not say Spwn made it
        const run = new GuestRun();

        // When - a plan is authorized there
        const told = held(
            await thrown(
                async () =>
                    await guest('borrowed', false, run.run).authorize(context, [
                        admin('install git', 'apt-get', 'install', 'git'),
                    ]),
            ),
        );

        // Then - it is refused by name, and nothing ran
        expect([told?.mode.code, told?.message, run.ran.length]).toStrictEqual([
            notMade.code,
            'system.not-made: borrowed',
            0,
        ]);
    });
});
