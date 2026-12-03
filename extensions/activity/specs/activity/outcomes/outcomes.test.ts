import { thisMac } from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';
import { background, newMachine, systemOf } from '@spwn/core/extensiontest';
import type { Machine } from '@spwn/core/extensiontest';
import { macos, settled } from '@spwn/test/double';

import { samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';
import { at, beat, failure, job, linux, macSample, ubuntuNow } from '../__setup__/world.ts';

type Exit = Awaited<ReturnType<Machine['command']>>[0];

type Outcome = {
    readonly answered: string;
    readonly args: readonly string[];
    readonly call: string;
    readonly exit: Exit;
    readonly on: Machine;
    readonly outcome: string;
    readonly refused: string;
};

const beats = [
    [0, 1],
    [30, 4],
    [60, 1.6],
    [600, 0.4],
] as const;

function done(on: Machine, args: readonly string[], outcome: string, answered: string): Outcome {
    return { answered, args, call: 'activity.show', exit: 0, on, outcome, refused: '' };
}

function refusing(
    on: Machine,
    args: readonly string[],
    outcome: string,
    refusal: { readonly exit: Exit; readonly said: string },
): Outcome {
    const { exit, said: refused } = refusal;
    return { answered: '', args, call: 'activity.show', exit, on, outcome, refused };
}

function mac(name: string): string {
    return `{"machine":"${name}","span":"6m","system":"macos","now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[${macSample}],"rates":[]}\n`;
}

// value: four beats on a machine, one of them before a sample was due, a Mac, this Mac, a machine that answers nothing,
// one that holds nothing, and one whose history is torn, and every outcome the call declares, once, each with the
// command that asks it, the exit and the streams it is held to.
async function prepared(e: Extension): Promise<{
    readonly dev: Machine;
    readonly gone: Machine;
    readonly outcomes: readonly Outcome[];
}> {
    const dev = newMachine('dev', e);
    for (const [second, load] of beats) {
        await beat(e, dev, second, load);
    }
    const mini = newMachine('mac', e).on(systemOf(macos));
    const here = newMachine(thisMac, e).on(systemOf(macos));
    await job(e).run(background(), here, at(0));
    await job(e).run(background(), mini, at(0));
    const gone = newMachine('gone', e).unplug();
    const torn = newMachine('torn', e);
    await torn.remember(background(), samples, '{"at":"noon","load":3}');
    const six = `{"machine":"dev","span":"6m","system":"linux","now":20,"peak":20,"mean":20,${ubuntuNow},"samples":[${linux(600, 20)}],"rates":[]}\n`;
    const rates =
        '"rates":[{"at":"2026-11-29T12:01:00Z","written":12,"received":2.1},{"at":"2026-11-29T12:10:00Z","written":2,"received":0.5}]';
    const hour = `{"machine":"dev","span":"1h","system":"linux","now":20,"peak":80,"mean":50,${ubuntuNow},"written":2,"received":0.5,"samples":[${linux(0, 50)},${linux(60, 80)},${linux(600, 20)}],${rates}}\n`;
    const nothing =
        '{"machine":"gone","span":"6m","samples":[{"at":"2026-11-29T12:00:00Z","unread":"`uname -s` did not answer: the machine does not answer"}],"rates":[]}\n';
    const idle = newMachine('idle', e);
    const show = ['activity', 'show', '--on'];
    return {
        dev,
        gone,
        outcomes: [
            done(dev, [...show, 'dev'], 'done', six),
            done(dev, [...show, 'dev', '--span', '1h'], 'done, over an hour', hour),
            done(mini, [...show, 'mac'], 'done, on a Mac', mac('mac')),
            done(here, [...show, thisMac], 'done, on this Mac', mac(thisMac)),
            done(gone, [...show, 'gone'], 'done, with a gap and no figure', nothing),
            done(
                idle,
                [...show, 'idle'],
                'done, before any sample',
                '{"machine":"idle","span":"6m","samples":[],"rates":[]}\n',
            ),
            refusing(torn, [...show, 'torn'], 'activity.unreadable', {
                exit: 1,
                said: 'activity.unreadable: torn: samples: json: unknown field "load"',
            }),
            refusing(dev, [...show, 'dev', '--span', '2d'], 'activity.unknown-span', {
                exit: 2,
                said: 'activity.unknown-span: 2d: the spans are [6m 1h 24h]',
            }),
        ],
    };
}

describe('outcomes', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfActivity: every declared outcome of the call, once, through the command the core derives, after the job of the extension ran on a clock held in memory and machines on the fake systems', async () => {
        // Given - the machines the beats and the jobs left, and the outcomes each is asked
        const e = activity();
        const { dev, gone, outcomes } = await prepared(e);

        // When - the machine that answers nothing is sampled again, and each outcome is asked through its command
        const unread = await failure(async () => {
            await job(e).run(background(), gone, at(0));
        });
        const got = [];
        for (const one of outcomes) {
            const [exit, answered, refused] = await one.on.command(...one.args);
            got.push({ answered, exit, outcome: one.outcome, refused });
        }

        // Then - four beats ran seven programs three times, a machine that answers nothing was not read, every stream is exact
        const wanted = outcomes.map((one) => ({
            answered: one.answered,
            exit: one.exit,
            outcome: one.outcome,
            refused: one.refused,
        }));
        expect(got).toStrictEqual(wanted);
        expect([dev.ran.length, unread]).toStrictEqual([
            21,
            '`uname -s` did not answer: the machine does not answer',
        ]);
    });

    test('testEveryDeclaredOutcomeOfActivity: the call has a specification of its success and of every failure it declares', async () => {
        // Given - the outcomes proved, and the outcomes the call declares
        const e = activity();
        const { dev, outcomes } = await prepared(e);
        const proven = new Set(
            outcomes.map((one) => `${one.call} ${one.outcome.split(',')[0] ?? ''}`),
        );

        // When - every declared outcome is listed
        const declared = (e.calls ?? []).flatMap((bound) => {
            const meta = bound(dev).meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
        });

        // Then - each was proved
        expect(declared.filter((outcome) => !proven.has(outcome))).toStrictEqual([]);
    });
});
