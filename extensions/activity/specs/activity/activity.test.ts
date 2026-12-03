import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { background, conformances, manifest, newMachine, reads, systemOf } from '@spwn/core/extensiontest';
import type { Machine } from '@spwn/core/extensiontest';
import { defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';
import { thisMac } from '@spwn/core/extension';
import type { Extension, Job, Page } from '@spwn/core/extension';

import * as contract from '../../contract/activity.ts';
import { activity } from '../../extension.ts';
import { Work } from '../../internal/application/work.ts';
import type { Reading } from '../../internal/domain/work.ts';
import { fake } from '../fake/meter.ts';

const noon = Date.UTC(2026, 10, 29, 12, 0, 0);

function at(second: number): Date {
    return new Date(noon + second * 1000);
}

function stamp(second: number): string {
    return at(second).toISOString().replace('.000Z', 'Z');
}

function job(e: Extension): Job {
    const [first] = e.jobs ?? [];
    if (first === undefined) {
        throw new Error('the extension declares no job');
    }
    return first;
}

function shown(e: Extension): Page {
    const [first] = e.pages ?? [];
    if (first === undefined) {
        throw new Error('the extension declares no page');
    }
    return first;
}

// value: Ubuntu, its kernel reporting that load on its two processors, and that much written and received since it
// started.
function loaded(load: number, written: number, received: number): SystemDefinition {
    const held = ubuntu.ground.hardware;
    if (held === undefined) {
        throw new Error('ubuntu holds no hardware');
    }
    return defineSystem({
        ...ubuntu,
        ground: { ...ubuntu.ground, hardware: { ...held, load: [load, 0, 0], received, written } },
    });
}

// value: a sample of Ubuntu as its ground holds it, taken at that second after noon, that busy, having written and
// received that much.
function linux(second: number, busy: number, written: number, received: number): string {
    return `{"at":"${stamp(second)}","system":"linux","busy":${String(busy)},"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224},"written":${String(written)},"received":${String(received)}}`;
}

// value: what the disks of the Ubuntu of the proofs wrote and its network received by each beat: 12 MB/s and 2.1 MB/s
// over the first minute, 2 MB/s and 0.5 MB/s over the nine after it.
const wrote: Readonly<Record<number, number>> = {
    0: 2_147_483_648,
    30: 2_147_483_648,
    60: 2_867_483_648,
    600: 3_947_483_648,
};
const received: Readonly<Record<number, number>> = {
    0: 734_003_200,
    30: 734_003_200,
    60: 860_003_200,
    600: 1_130_003_200,
};

const ubuntuNow =
    '"memory":{"used":897101824,"total":4118327296},"disk":{"used":4978831360,"total":31025332224}';

const macSample =
    '{"at":"2026-11-29T12:00:00Z","system":"macos","busy":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"written":8589934592,"received":1073741824}';

async function beat(e: Extension, machine: Machine, second: number, load: number): Promise<void> {
    await job(e).run(
        background(),
        machine.on(systemOf(loaded(load, wrote[second] ?? 0, received[second] ?? 0))),
        at(second),
    );
}

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
        return '';
    } catch (error) {
        return said(error);
    }
}

// value: the document of the page of a machine, drawn from what `activity.show` answered over the span, after
// checking that the reading ran no program and that the document is sound and fits its pattern.
async function drawn(e: Extension, machine: Machine, span: string): Promise<string> {
    const ran = machine.ran.length;
    const read = reads(e, shown(e), async () => await Promise.resolve(machine));
    const document = await read?.(background(), machine.name(), span);
    expect(machine.ran.slice(ran)).toStrictEqual([]);
    return JSON.stringify(document);
}

describe('activity', () => {
    test('testTheExtensionConformsToTheAPI: every concept the extension meets is held, and nothing is reached that is not declared', async () => {
        // Given - the extension
        const e = activity();

        // When - each concept it meets is judged
        const refused: Record<string, readonly string[]> = {};
        for (const [name, refusals] of conformances(e)) {
            const found = await refusals();
            if (found.length > 0) {
                refused[name] = found;
            }
        }

        // Then - none is broken
        expect(refused).toStrictEqual({});
    });

    test('testTheManifestIsTheValue: the grants, the admin plans, the home and the far commands the extension declares are what its extension.yaml says', () => {
        // Given - the extension, and the file the program lists it by
        const e = activity();
        const held = readFileSync(join(import.meta.dir, '..', '..', 'extension.yaml'), 'utf8');

        // Then - the file is the value, and the owner's words in it are the ones the value holds
        expect(manifest(e)).toBe(held);
        expect(e.grants).toStrictEqual(['run-on-machine']);
        expect(e.admin).toBeUndefined();
        expect(e.home).toBeUndefined();
        expect(held).toContain('    - call: activity.show\n      on: machine\n      bare: true\n      far: true\n');
    });

    test('testEveryDeclaredOutcomeOfActivity: every declared outcome of the call, once, through the command the core derives, after the job of the extension ran on a clock held in memory and machines on the fake systems', async () => {
        // Given - four beats on a machine, one of them before a sample was due, a Mac, this Mac, a machine that answers
        // nothing, one that holds nothing, and one whose history is torn
        const e = activity();
        const dev = newMachine('dev', e);
        for (const [second, load] of [
            [0, 1.0],
            [30, 4.0],
            [60, 1.6],
            [600, 0.4],
        ] as const) {
            await beat(e, dev, second, load);
        }
        const mac = newMachine('mac', e).on(systemOf(macos));
        const here = newMachine(thisMac, e).on(systemOf(macos));
        await job(e).run(background(), here, at(0));
        await job(e).run(background(), mac, at(0));
        const gone = newMachine('gone', e).unplug();
        const idle = newMachine('idle', e);
        const torn = newMachine('torn', e);
        await torn.remember(background(), contract.samples, '{"at":"noon","load":3}');
        const outcomes = [
            {
                answered:
                    `{"machine":"dev","span":"6m","system":"linux","now":20,"peak":20,"mean":20,${ubuntuNow},"samples":[${linux(600, 20, wrote[600] ?? 0, received[600] ?? 0)}],"rates":[]}` +
                    '\n',
                args: ['activity', 'show', '--on', 'dev'],
                call: 'activity.show',
                exit: 0,
                on: dev,
                outcome: 'done',
                refused: '',
            },
            {
                answered:
                    `{"machine":"dev","span":"1h","system":"linux","now":20,"peak":80,"mean":50,${ubuntuNow},"written":2,"received":0.5,"samples":[` +
                    `${linux(0, 50, wrote[0] ?? 0, received[0] ?? 0)},${linux(60, 80, wrote[60] ?? 0, received[60] ?? 0)},${linux(600, 20, wrote[600] ?? 0, received[600] ?? 0)}],` +
                    '"rates":[{"at":"2026-11-29T12:01:00Z","written":12,"received":2.1},{"at":"2026-11-29T12:10:00Z","written":2,"received":0.5}]}\n',
                args: ['activity', 'show', '--on', 'dev', '--span', '1h'],
                call: 'activity.show',
                exit: 0,
                on: dev,
                outcome: 'done, over an hour',
                refused: '',
            },
            {
                answered: `{"machine":"mac","span":"6m","system":"macos","now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[${macSample}],"rates":[]}\n`,
                args: ['activity', 'show', '--on', 'mac'],
                call: 'activity.show',
                exit: 0,
                on: mac,
                outcome: 'done, on a Mac',
                refused: '',
            },
            {
                answered: `{"machine":"This Mac","span":"6m","system":"macos","now":20,"peak":20,"mean":20,"memory":{"used":15032385536,"total":17179869184},"disk":{"used":12884901888,"total":31025332224},"samples":[${macSample}],"rates":[]}\n`,
                args: ['activity', 'show', '--on', thisMac],
                call: 'activity.show',
                exit: 0,
                on: here,
                outcome: 'done, on this Mac',
                refused: '',
            },
            {
                answered:
                    '{"machine":"gone","span":"6m","samples":[{"at":"2026-11-29T12:00:00Z","unread":"`uname -s` did not answer: the machine does not answer"}],"rates":[]}\n',
                args: ['activity', 'show', '--on', 'gone'],
                call: 'activity.show',
                exit: 0,
                on: gone,
                outcome: 'done, with a gap and no figure',
                refused: '',
            },
            {
                answered: '{"machine":"idle","span":"6m","samples":[],"rates":[]}\n',
                args: ['activity', 'show', '--on', 'idle'],
                call: 'activity.show',
                exit: 0,
                on: idle,
                outcome: 'done, before any sample',
                refused: '',
            },
            {
                answered: '',
                args: ['activity', 'show', '--on', 'torn'],
                call: 'activity.show',
                exit: 1,
                on: torn,
                outcome: 'activity.unreadable',
                refused: 'activity.unreadable: torn: samples: json: unknown field "load"',
            },
            {
                answered: '',
                args: ['activity', 'show', '--on', 'dev', '--span', '2d'],
                call: 'activity.show',
                exit: 2,
                on: dev,
                outcome: 'activity.unknown-span',
                refused: 'activity.unknown-span: 2d: the spans are [6m 1h 24h]',
            },
        ];

        // When - the machine that answers nothing is sampled, and each outcome is asked through its command
        const unread = await failure(async () => {
            await job(e).run(background(), gone, at(0));
        });
        const got = [];
        for (const one of outcomes) {
            const [exit, answered, refused] = await one.on.command(...one.args);
            got.push({ answered, exit, outcome: one.outcome, refused });
        }

        // Then - the four beats ran seven programs three times, a machine that answers nothing was not read, every
        // stream is exact, and every outcome the call declares was proved
        expect(dev.ran).toHaveLength(21);
        expect(unread).toBe('`uname -s` did not answer: the machine does not answer');
        expect(got).toStrictEqual(
            outcomes.map((one) => ({
                answered: one.answered,
                exit: one.exit,
                outcome: one.outcome,
                refused: one.refused,
            })),
        );
        const proven = new Set(outcomes.map((one) => `${one.call} ${one.outcome.split(',')[0] ?? ''}`));
        const declared = (e.calls ?? []).flatMap((bound) => {
            const meta = bound(dev).meta();
            return [`${meta.name} done`, ...meta.errors.map((mode) => `${meta.name} ${mode.code}`)];
        });
        expect(declared.filter((outcome) => !proven.has(outcome))).toStrictEqual([]);
    });

    test('testThePageIsTheDocumentTheDesktopDraws: four tiles, CPU and memory with their series, the disk and the network in megabytes a second with the series of their rates; the machine\'s row, which opens its place; no process; the span picked', async () => {
        // Given - three samples of a machine, and a page that is drawn from what was kept
        const e = activity();
        const dev = newMachine('dev', e);
        for (const [second, load] of [
            [0, 1.0],
            [60, 1.6],
            [600, 0.4],
        ] as const) {
            await beat(e, dev, second, load);
        }
        const want =
            '{"blocks":[' +
            '{"kind":"tiles","tiles":[' +
            '{"line":"","reads":{"kind":"amount","amount":{"unit":"percent","value":20}},"series":{"ceiling":100,"measure":1,"points":[50,80,20]},"title":"CPU"},' +
            '{"line":"","reads":{"kind":"amount","amount":{"of":3.8,"unit":"GB","value":0.8}},"series":{"ceiling":3.8,"measure":2,"points":[0.8,0.8,0.8]},"title":"Memory"},' +
            '{"line":"","reads":{"kind":"amount","amount":{"note":"written","unit":"MB/s","value":2}},"series":{"ceiling":12,"measure":3,"points":[12,2]},"title":"Disk"},' +
            '{"line":"","reads":{"kind":"amount","amount":{"note":"in","unit":"MB/s","value":0.5}},"series":{"ceiling":3,"measure":4,"points":[2.1,0.5]},"title":"Network"}]},' +
            '{"kind":"table","columns":["Machine","Kind","CPU","Memory","State"],"none":"No Mac is listed.","rows":[[' +
            '{"kind":"named","label":"dev","mark":"blue","nested":true,"opens":"machine/dev"},' +
            '{"kind":"text","quiet":true,"text":"Linux workspace · on This Mac"},' +
            '{"kind":"spark","amount":{"unit":"percent","value":20},"series":{"ceiling":100,"measure":1,"points":[50,80,20]}},' +
            '{"kind":"meter","amount":{"of":3.8,"unit":"GB","value":0.8},"measure":2},' +
            '{"kind":"badge","text":"Running","tone":"ok"}]],"title":"By machine"},' +
            '{"kind":"table","columns":["Process","Machine","CPU","Memory"],"none":"No process is listed.","rows":[],"title":"Busiest"}],' +
            '"none":"What a machine reports appears here as soon as it does.","says":"dev · last 1 h",' +
            '"span":{"options":[{"id":"6m","label":"6 min"},{"id":"1h","label":"1 h"},{"id":"24h","label":"24 h"}],"picked":"1h"}}';

        // When - it is drawn over an hour
        const got = await drawn(e, dev, '1h');

        // Then - it is the document, in the demo's shape
        expect(got).toBe(want);
    });

    test('testThisMacIsDrawnAsTheComputerItself: this Mac\'s row is marked a Mac, at the top of the tree, online, and opens its own place; with one sample, the disk and the network have no rate yet and say so', async () => {
        // Given - one sample of this Mac
        const e = activity();
        const here = newMachine(thisMac, e).on(systemOf(macos));
        await job(e).run(background(), here, at(0));

        // When - its page is drawn
        const got = await drawn(e, here, '6m');

        // Then - it is the computer itself
        for (const want of [
            '{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Disk"}',
            '{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Network"}',
            '[{"kind":"named","label":"This Mac","mark":"mac","nested":false,"opens":"machine/This Mac"},{"kind":"text","quiet":true,"text":"This Mac · macOS"},',
            '{"kind":"badge","text":"Online","tone":"ok"}]]',
        ]) {
            expect(got).toContain(want);
        }
    });

    test('testTheSamplerTheCheckAndTheBriefReadTheSameHistory: the sampler follows the seconds its configuration names, the history keeps no more than it declares, the check finds three samples read in a row over the configured limit, the line of its page says the last sample and the peak, and a machine that says nothing leaves a gap', async () => {
        // Given - a history that keeps four, a sampler that waits ten seconds, and a meter held in memory
        const configured: Extension = {
            configuration: contract.configuration,
            histories: [
                {
                    description: "The samples of a machine's activity, the newest last.",
                    keeps: 4,
                    name: contract.samples,
                },
            ],
            name: 'activity',
            summary: 'See how hard a machine works.',
        };
        const readings = new Map<string, Reading>();
        const work = new Work(fake(readings));
        const context = background();
        const dev = newMachine('dev', configured).configure('every', '10');
        const before = await work.brief(context, dev);

        // When - seven beats say how busy it is
        for (const [second, busy] of [
            [0, 20],
            [5, 99],
            [10, 95],
            [20, 96],
            [29, 99],
            [30, 97],
            [40, 120],
        ] as const) {
            readings.set('dev', {
                busy,
                disk: { total: 4, used: 3 },
                memory: { total: 2, used: 1 },
                received: 0,
                system: 'linux',
                written: 0,
            });
            await work.sample(context, dev, at(second));
        }
        const read = await work.read(context, dev, { span: null });
        const found = await work.overloaded(context, dev);
        const lenient = await work.overloaded(context, dev.configure('overloaded', '96'));
        const line = await work.brief(context, dev);
        readings.delete('dev');
        const gap = await failure(async () => {
            await work.sample(context, dev.configure('overloaded', '90'), at(60));
        });
        const gapLine = await work.brief(context, dev);
        const afterGap = await work.overloaded(context, dev);
        const flat = newMachine('flat', configured);
        readings.set('flat', {
            busy: 40,
            disk: { total: 4, used: 3 },
            memory: { total: 2, used: 1 },
            received: 0,
            system: 'linux',
            written: 0,
        });
        await work.sample(context, flat, at(0));
        await work.sample(context, flat, at(60));

        // Then - seven beats, five of them due, four kept; the check, the lenient check, the line, the gap and the flat
        // line say the same history
        expect(before).toBe('not sampled yet');
        expect([read.samples.map((one) => one.busy), read.now, read.peak, read.mean]).toStrictEqual([
            [95, 96, 97, 120],
            120,
            120,
            102,
        ]);
        expect(read.samples.map((one) => one.at)).toStrictEqual([10, 20, 30, 40].map(stamp));
        expect(found).toStrictEqual([
            {
                repair: 'run `activity show dev`, then stop what works too hard on it',
                says: 'dev is overloaded: its last 3 samples keep more than 90% of its processors busy',
            },
        ]);
        expect(lenient).toStrictEqual([]);
        expect(line).toBe('120% busy, 120% at its peak');
        expect(gap).toBe('the machine says nothing of its work');
        expect(gapLine).toBe('not read: the machine says nothing of its work');
        expect(afterGap).toStrictEqual([]);
        expect(await work.brief(context, flat)).toBe('40% busy');
    });

    test('testAGapKeepsNoSecretOfWhy: the gap a machine leaves keeps why it was not read screened, so its words and the line that reads them hold no secret a tool wrote', async () => {
        // Given - a meter that refuses with a token in its words
        const token = `ghp_${'A1b2C3d4E5'.repeat(4)}`;
        const work = new Work({
            read: async () => await Promise.reject(new Error(`the registry refused ${token}`)),
        });
        const context = background();
        const dev = newMachine('dev', activity());

        // When - the machine is sampled, then read
        const sampled = await failure(async () => {
            await work.sample(context, dev, at(0));
        });
        const read = await work.read(context, dev, { span: null });
        const line = await work.brief(context, dev);

        // Then - the gap and the line hold no token
        expect(sampled).toContain('the registry refused');
        expect(read.samples.map((one) => one.unread)).toStrictEqual(['the registry refused withheld']);
        expect(line).not.toContain(token);
    });

    test('testEveryMachineIsOneRowOfByMachine: each machine of the scope is its own row, one never sampled or never read says so, and the tiles are the figures of the first machine read', async () => {
        // Given - the page of every machine, handed what a scope of three machines answered
        const e = activity();
        const dev = newMachine('dev', e);
        await beat(e, dev, 0, 1);
        await beat(e, dev, 60, 1.6);
        const answered = await e.calls?.[0]?.(dev).invoke(background(), '{"span":"1h"}');
        const scoped = `{"scope":"all","rows":[{"target":"dev","answer":${answered ?? ''}},{"target":"idle","answer":{"machine":"idle","span":"1h","samples":[],"rates":[]}},{"target":"gone","missed":{"why":"the machine does not answer"}}]}`;

        // When - it is drawn
        const document = shown(e).every?.(scoped);
        const drawn = JSON.stringify(document);

        // Then - it says the figures of the first machine read, and one row each
        expect(document?.says).toBe('All machines · the figures of dev · last 1 h');
        expect(drawn).toContain('"title":"By machine"');
        expect(drawn).toContain('{"kind":"text","quiet":true,"text":"never sampled"}');
        expect(drawn).toContain('{"kind":"text","quiet":true,"text":"the machine does not answer"}');
        expect(document?.scope?.options.map((one) => one.id)).toStrictEqual(['all', 'dev', 'idle', 'gone']);
    });
});
