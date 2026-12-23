import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import {
    cloned,
    digestOf,
    doesOf,
    keptBy,
    openedOver,
    outcome,
    reopened,
    said,
    started,
} from './__setup__/fleet.ts';
import type { Said } from './__setup__/fleet.ts';
import { edited } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

// value: the step of the fleet's plugin `@fleet/dev-apt` as a plan shows it once its file changed since its install:
// its words, then the mark and the plugin's sum now.
const changedStep =
    /^install \S+ \(1\.0\) with apt for @fleet\/dev-apt; changed since its install, its sum now sha256:[0-9a-f]{64}$/u;

// value: the address the fleet's plugin `@fleet/rtk` fetches its maker's script from.
const rtkServed = 'https://raw.githubusercontent.com/rtk-ai/rtk/develop/install.sh';

// value: a step of the fleet's plugin `@fleet/rtk` as a plan shows it once its file changed since its install: the
// script fetched from its address, the shell that runs it now, of the plugin at its sum, then the mark and the plugin's
// sum now.
const changedRtk =
    /^run the install script of @fleet\/rtk, fetched from \S+ as the install runs and run by bash, of the plugin sha256:[0-9a-f]{64}; changed since its install, its sum now sha256:[0-9a-f]{64}$/u;

// value: a machine's plan of the file it follows, then its apply on a person's word by the digest that plan answered.
function appliedOn(place: Place, machine: string): readonly [Said, Said] {
    const planned = said(place, ['machinefile', 'plan', '--on', machine, '--json']);
    const applied = said(place, [
        'machinefile',
        'apply',
        '--on',
        machine,
        '--seen',
        digestOf(planned.stdout),
        '--yes',
        '--json',
    ]);
    return [planned, applied];
}

describe('consent', () => {
    // invariant: a plugin the owner changes in his clone of the fleet is consented to per machine by the day's apply of
    // the plan that shows it (DECISIONS of 2026-12-10, FLEET-CONSENT: the day's apply --seen is the consent): after
    // `sources update`, each machine's plan marks its steps "changed since its install" with its new sum, the digest
    // read before the update no longer applies, and the new one carries it, with no `plugins install --confirm`. Words
    // that run nothing are planned by none, though a digest read before them names another commit and is refused.
    test("a plugin of the fleet changed in the owner's clone is planned again on two machines, marked, and applied by each machine's apply --seen; the digest read before the change runs nothing", async () => {
        // Given - two fresh Ubuntu machines that follow @fleet/linux-dev, each applied once
        const { engine, place } = await openedOver('linux');
        const made = [...(await started(place)), ...(await started(place, 'ci'))];
        const clone = cloned(homed());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const first = ['dev', 'ci'].map((machine) => {
            said(place, ['machinefile', 'follow', '@fleet/linux-dev', '--on', machine]);
            return appliedOn(place, machine);
        });
        const old = digestOf(said(place, ['machinefile', 'plan', '--on', 'dev', '--json']).stdout);

        // When - the owner commits a comment in a plugin of his clone, then another package, each taken and applied
        edited(clone, 'dev-apt', '# a byte more\n');
        const commented = said(place, ['sources', 'update', 'fleet']);
        const passed = said(place, ['machinefile', 'apply', '--on', 'dev', '--seen', old, '--yes']);
        const [same, nothing] = appliedOn(place, 'dev');
        edited(clone, 'dev-apt', '- zip\n', '- unzip\n');
        const updated = said(place, ['sources', 'update', 'fleet']);
        const stale = said(place, ['machinefile', 'apply', '--on', 'dev', '--seen', old, '--yes']);
        const second = ['dev', 'ci'].map((machine) => appliedOn(place, machine));
        const after = ['dev', 'ci'].map((machine) =>
            doesOf(said(place, ['machinefile', 'plan', '--on', machine, '--json']).stdout),
        );
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the comment planned nothing; the digest read before it, which names another commit, ran nothing
        expect([
            outcome(commented),
            outcome(passed),
            doesOf(same.stdout),
            outcome(nothing),
            doesOf(nothing.stdout),
        ]).toStrictEqual([
            [0, ''],
            [2, expect.stringContaining('the plan is no longer the one you read')],
            [],
            [0, ''],
            [],
        ]);

        // Then - each answered; the old digest refused, each plan marked, each apply ran it, and nothing is left
        expect([
            made,
            outcome(added),
            first.map(([planned, applied]) => [outcome(planned), outcome(applied)]),
            outcome(updated),
            outcome(stale),
            ended,
        ]).toStrictEqual([
            [true, true, true, true],
            [0, ''],
            [
                [
                    [0, ''],
                    [0, ''],
                ],
                [
                    [0, ''],
                    [0, ''],
                ],
            ],
            [0, ''],
            [2, expect.stringContaining('the plan is no longer the one you read')],
            0,
        ]);
        expect(
            second.map(([planned, applied]) => {
                const devApt = doesOf(planned.stdout).filter((one) =>
                    one.includes(' for @fleet/dev-apt'),
                );
                return [
                    outcome(planned),
                    devApt.length,
                    devApt.every((one) => changedStep.test(one)),
                    outcome(applied),
                    doesOf(applied.stdout).filter((one) => changedStep.test(one)).length,
                ];
            }),
        ).toStrictEqual(['dev', 'ci'].map(() => [[0, ''], 10, true, [0, ''], 10]));
        expect(after).toStrictEqual([[], []]);
    }, 240_000);

    // invariant: the night never gives the word, whatever the call that beats it carries: after `sources update` changed
    // a plugin of the fleet whose steps ask no rights, a beat asked with `--yes` at the hour runs none of them and
    // fetches none of its scripts, since it reaches no address for a plan it will not run, and the plugin stays marked in the plan, its record as it was (DECISIONS of 2026-12-10, FLEET-CONSENT; the Fable read of
    // 2026-12-11, finding 1).
    test("a beat asked with --yes at the night's hour, after a plugin of the fleet changed in the owner's clone, runs none of its steps: the plan still shows it marked", async () => {
        // Given - an Ubuntu following @fleet/linux-dev at this UTC hour, its night seen an hour ahead, then rtk changed
        const hour = `${String(new Date().getUTCHours()).padStart(2, '0')}:00`;
        const { engine: opening, place, state } = await openedOver('linux');
        await opening.stdin.end();
        const shut = await endedWithin(opening);
        const engine = await reopened(place, 'Etc/GMT-1');
        const made = await started(place);
        const clone = cloned(homed());
        const added = said(place, ['sources', 'add', 'fleet', '--clone', clone]);
        const followed = said(place, [
            'machinefile',
            'follow',
            '@fleet/linux-dev',
            '--on',
            'dev',
            '--nightly',
            hour,
        ]);
        const [, first] = appliedOn(place, 'dev');
        said(place, ['engine', 'beat', 'dev']);
        edited(clone, 'rtk', 'shell: bash', 'shell: sh');
        const updated = said(place, ['sources', 'update', 'fleet']);
        await engine.stdin.end();
        const closed = await endedWithin(engine);

        // When - the engine opens again on UTC, so the hour came; the machine started, a beat is asked with --yes
        const again = await reopened(place, 'UTC');
        const restarted = await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
        const before = keptBy(state).ran.length;
        said(place, ['engine', 'beat', 'dev', '--yes']);
        const ran = keptBy(state).ran.slice(before);
        const plan = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const planned = doesOf(plan.stdout).filter((one) => one.includes('@fleet/rtk'));
        await again.stdin.end();
        const ended = await endedWithin(again);

        // Then - the beat neither fetched nor ran rtk's script, and the plan still holds it, marked
        expect([
            [shut, closed, ended],
            made,
            outcome(added),
            outcome(followed),
            outcome(first),
            outcome(updated),
            restarted.startsWith('{"answer"'),
            outcome(plan),
        ]).toStrictEqual([
            [0, 0, 0],
            [true, true],
            [0, ''],
            [0, ''],
            [0, ''],
            [0, ''],
            true,
            [0, ''],
        ]);
        expect([
            ran.filter((line) => line.includes(rtkServed)),
            planned.length > 0,
            planned.every((one) => changedRtk.test(one)),
        ]).toStrictEqual([[], true, true]);
    }, 240_000);
});
