import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { thisMac } from '@spwn/core/extension';
import type { Extension } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { at, failure } from '../../../__tests__/activity/clock.ts';
import {
    beat,
    fresh,
    job,
    linux,
    macSample,
    over,
    ubuntuNow,
} from '../../../__tests__/activity/world.ts';
import type { Emulated } from '../../../__tests__/activity/world.ts';
import { samples } from '../../../contract/activity.ts';
import { activity } from '../../../extension.ts';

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

// value: how an answer ends: the verdict of a machine whose last three samples were read and are not all over the
// limit, and the limit alone of one that has no such three.
const calm = '"overloaded":false,"limit":90}';
const unknown = '"limit":90}';

// value: why a machine that is not overloaded is: nothing was read of it.
const calmed = '{"machine":"dev","cause":"not-overloaded"}\n';

function shownOfAMac(name: string): string {
    return `{"machine":"${name}","span":"6m","system":"macos","cores":8,"now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[${macSample}],"rates":[],${unknown}\n`;
}

// value: four beats on a machine, one of them before a sample was due, a Mac, this Mac, a machine that answers nothing,
// one that holds nothing, and one whose history is torn, and every outcome the call declares, once, each with the
// command that asks it, the exit and the streams it is held to.
async function prepared(
    e: Extension,
    ubuntu: Emulated,
    mac: Emulated,
): Promise<{
    readonly dev: Machine;
    readonly gone: Machine;
    readonly outcomes: readonly Outcome[];
}> {
    const dev = newMachine('dev', e);
    for (const [second, load] of beats) {
        await beat(e, dev, { load, second, system: ubuntu });
    }
    const mini = newMachine('mac', e).on(over(mac, 'macos'));
    const here = newMachine(thisMac, e).on(over(mac, 'macos'));
    await job(e).run(background(), here, at(0));
    await job(e).run(background(), mini, at(0));
    const gone = newMachine('gone', e).unplug();
    const torn = newMachine('torn', e);
    await torn.remember(background(), samples, '{"at":"noon","load":3}');
    const six = `{"machine":"dev","span":"6m","system":"linux","cores":2,"now":20,"peak":20,"mean":20,${ubuntuNow},"samples":[${linux(600, 20)}],"rates":[],${calm}\n`;
    const rates =
        '"rates":[{"at":"2026-11-29T12:01:00Z","written":12,"received":2.1},{"at":"2026-11-29T12:10:00Z","written":2,"received":0.5}]';
    const hour = `{"machine":"dev","span":"1h","system":"linux","cores":2,"now":20,"peak":80,"mean":50,${ubuntuNow},"written":2,"received":0.5,"samples":[${linux(0, 50)},${linux(60, 80)},${linux(600, 20)}],${rates},${calm}\n`;
    const nothing = `{"machine":"gone","span":"6m","samples":[{"at":"2026-11-29T12:00:00Z","unread":"\`/bin/sh\` did not answer: the machine does not answer"}],"rates":[],${unknown}\n`;
    const idle = newMachine('idle', e);
    const show = ['activity', 'show', '--on'];
    return {
        dev,
        gone,
        outcomes: [
            done(dev, [...show, 'dev'], 'done', six),
            done(dev, [...show, 'dev', '--span', '1h'], 'done, over an hour', hour),
            done(mini, [...show, 'mac'], 'done, on a Mac', shownOfAMac('mac')),
            done(here, [...show, thisMac], 'done, on this Mac', shownOfAMac(thisMac)),
            done(gone, [...show, 'gone'], 'done, with a gap and no figure', nothing),
            done(
                idle,
                [...show, 'idle'],
                'done, before any sample',
                `{"machine":"idle","span":"6m","samples":[],"rates":[],${unknown}\n`,
            ),
            refusing(torn, [...show, 'torn'], 'activity.unreadable', {
                exit: 1,
                said: 'activity.unreadable: torn: samples: json: unknown field "load"',
            }),
            refusing(dev, [...show, 'dev', '--span', '2d'], 'activity.unknown-span', {
                exit: 2,
                said: 'activity.unknown-span: 2d: the spans are [6m 1h 24h]',
            }),
            {
                ...done(dev, ['activity', 'cause', '--on', 'dev'], 'done', calmed),
                call: 'activity.cause',
            },
            {
                ...refusing(torn, ['activity', 'cause', '--on', 'torn'], 'activity.unreadable', {
                    exit: 1,
                    said: 'activity.unreadable: torn: samples: json: unknown field "load"',
                }),
                call: 'activity.cause',
            },
        ],
    };
}

// value: what the outcomes asked on the machines of a proof: each outcome with the streams its command answered, how many programs the
// beats ran on `dev`, what the machine that answers nothing said when sampled again, and the outcomes the call declares.
async function asked(
    e: Extension,
    ubuntu: Emulated,
    mac: Emulated,
): Promise<{
    readonly declared: readonly string[];
    readonly got: readonly Omit<Outcome, 'args' | 'call' | 'on'>[];
    readonly outcomes: readonly Outcome[];
    readonly ran: number;
    readonly unread: string;
}> {
    const { dev, gone, outcomes } = await prepared(e, ubuntu, mac);
    const unread = await failure(async () => {
        await job(e).run(background(), gone, at(0));
    });
    const got = [];
    for (const one of outcomes) {
        const [exit, answered, refused] = await one.on.command(...one.args);
        got.push({ answered, exit, outcome: one.outcome, refused });
    }
    const declared = (e.calls ?? []).flatMap((bound) => {
        const meta = bound(dev).meta();
        return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
    });
    return { declared, got, outcomes, ran: dev.ran.length, unread };
}

describe('outcomes', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfActivity: every declared outcome of the call, once, through the command the core derives, after the job of the extension ran on a clock held in memory and machines on the fake systems', async () => {
        // Given - the machines the beats and the jobs left, and the outcomes each is asked
        const e = activity();
        const { linux: ubuntu, mac } = fresh();

        // When - the machine that answers nothing is sampled again, and each outcome is asked through its command
        const value = await mac.hosted(ubuntu.hosted(asked(e, ubuntu, mac)));

        // Then - four beats ran one program three times, a machine that answers nothing was not read, every stream is exact
        const wanted = value.outcomes.map((one) => ({
            answered: one.answered,
            exit: one.exit,
            outcome: one.outcome,
            refused: one.refused,
        }));
        expect(value.got).toStrictEqual(wanted);
        expect([value.ran, value.unread]).toStrictEqual([
            3,
            '`/bin/sh` did not answer: the machine does not answer',
        ]);
    });

    test('testEveryDeclaredOutcomeOfActivity: the call has a specification of its success and of every failure it declares', async () => {
        // Given - the outcomes proved, and the outcomes the call declares
        const e = activity();
        const { linux: ubuntu, mac } = fresh();
        const value = await mac.hosted(ubuntu.hosted(asked(e, ubuntu, mac)));
        const proven = new Set(
            value.outcomes.map((one) => `${one.call} ${one.outcome.split(',')[0] ?? ''}`),
        );

        // When - every declared outcome is listed
        const { declared } = value;

        // Then - each was proved
        expect(declared.filter((outcome) => !proven.has(outcome))).toStrictEqual([]);
    });
});
