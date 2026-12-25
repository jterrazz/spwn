import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { seriesOf } from '../../../../outbound/engine/fleet/series.ts';
import { Overlaying } from '../../overlays/__tests__/given.tsx';
import { module as devices } from '../../pages/devices/page.tsx';
import { fixture, flat, hosted, NOW } from '../../pages/journal/__tests__/hosted.tsx';
import { cpuOf } from '../../pages/machines/load.ts';
import { module as post } from '../../pages/overview/page.tsx';
import { ExtensionTab } from '../../tabs/extensions/extension.tsx';
import { barStyle, historyOf, latest, observed, sinceOf, sparkOf, strainOf } from '../activity.ts';

const GB = 1024 ** 3;
type End = 'gap' | 'low' | 'old' | 'undated';
function history(end: End) {
    const until = end === 'old' ? NOW - 3_600_000 : NOW;
    const disk = { used: 40 * GB, total: 100 * GB };
    return {
        cores: 8,
        disk,
        samples: Array.from({ length: 120 }, (_, i) => {
            const at = new Date(until - (119 - i) * 30_000).toISOString();
            return i === 119 && end === 'gap'
                ? { at, unread: 'offline' }
                : {
                      ...(end === 'undated' ? {} : { at }),
                      busy: i === 118 ? 171 : 12,
                      disk,
                      memory: { total: 16 * GB, used: (i === 118 ? 14 : 4) * GB },
                  };
        }),
    };
}

const activityTab: typeof post = {
    Page: () => <ExtensionTab id="usage" machine="This Mac" />,
    routes: ['machine'],
};

// value: the fleet of one device, or of several, whose cards stand side by side.
function fleetAt(end: End, many = false): Fleet {
    const answer = history(end);
    const usage: Fleet['usage'] = (_, metric) => (receive) => {
        receive({
            kind: 'read',
            at: NOW,
            kept: false,
            value: seriesOf(answer, metric) ?? UNSERVED,
        });
        return () => undefined;
    };
    return { ...fixture(many ? 'drawn' : 'real'), usage };
}

async function screens(end: End) {
    const fleet = fleetAt(end);
    const render = async (page: typeof post, route: string) =>
        await component.render(<Overlaying seen={[]}>{hosted(page, route, { fleet })}</Overlaying>);
    const command = await render(post, '#/overview');
    const activity = await render(activityTab, '#/machine/This%20Mac/usage');
    const capacity = await render(devices, '#/devices');
    return {
        command: flat(command.content.text),
        drawn: command.html.text
            .split('class="spark"')
            .slice(1)
            .filter((one) => one.split('</div>')[0]?.includes('<i') === true).length,
        activity: flat(activity.content.text),
        chart: activity.html.text,
        capacity: flat(capacity.content.text),
    };
}

const run = (values: readonly number[], extra: object = {}) =>
    seriesOf(
        {
            cores: 8,
            samples: values.map((busy, i) => ({
                at: new Date(NOW - (values.length - 1 - i) * 60_000).toISOString(),
                busy,
            })),
            ...extra,
        },
        'cpu',
    );

describe('activity', () => {
    test.each(['gap', 'low', 'old'] as const)('last sample after a peak, ending %s', (end) => {
        // Given - two raw samples in each peak bar
        const answer = history(end);
        const cpu = seriesOf(answer, 'cpu');
        // Then - current values, gap and timestamp are independent of the final peak
        expect(cpu?.bars.at(-1)).toBe(171);
        expect(cpu?.sample).toStrictEqual({
            at: end === 'old' ? NOW - 3_600_000 : NOW,
            value: end === 'gap' ? undefined : 12,
            ...(end === 'gap'
                ? { disk: { total: 100, free: 60 }, known: 171, read: NOW - 30_000 }
                : {}),
        });
        expect(seriesOf(answer, 'memory')?.sample?.value).toBe(end === 'gap' ? undefined : 4);
        expect(cpu?.disk).toStrictEqual(end === 'gap' ? undefined : { total: 100, free: 60 });
    });

    test('a low final observation follows a high peak', async () => {
        // Given - the last pair reads 171% and 12%
        const { command, activity, chart, capacity } = await screens('low');
        // Then - current figures across screens and a neutral historical peak
        expect(command).toContain('Load Calm 12% 100% Memory 25%');
        expect(activity).toContain('Calm · 12%');
        expect(activity).toContain('Peak 171%');
        expect([chart.includes('class="hi"'), chart.includes('class="peak"')]).toStrictEqual([
            false,
            true,
        ]);
        expect(capacity).toContain('4 GB of 16 GB');
    });

    test.each(['old', 'gap'] as const)(
        'the %s ending cannot supply current figures',
        async (end) => {
            // Given - a missing or stale final sample
            const { command, activity, chart, capacity } = await screens(end);
            const [time, read] = end === 'old' ? ['09:00', '09:00'] : ['10:00', '09:59'];
            // Then - the last figure read stands, dated and without a verdict, never as the one of now
            expect(command).not.toMatch(
                /Calm|Overloaded|memory free|60 GB free|another version of Spwn/u,
            );
            expect(capacity).not.toMatch(/Memory in use|Disk in use/u);
            expect(activity).not.toMatch(/Calm|Overloaded|% now/u);
            expect(chart).not.toMatch(/>now<\/span>|class="hi"/u);
            expect([
                command.split(`Last read ${read}`).length === 2 &&
                    command.includes(`Load ${end === 'old' ? '12%' : '171%'}`),
                new RegExp(`${end === 'old' ? '12%' : '171%'} Last read ${read}`, 'u').test(
                    activity,
                ),
                !/No reading|—/u.test(`${command}${activity}`),
                activity.includes(time),
                activity.includes('Peak 171%'),
            ]).toStrictEqual([true, true, true, true, true]);
        },
    );

    test.each([
        ['old', true],
        ['undated', false],
    ] as const)('bars of the %s ending are drawn only under their age', async (end, dated) => {
        // Given - samples with no current figure
        const { command, drawn } = await screens(end);

        // Then - the bars and their age, or neither
        expect(command.includes('Last read')).toBe(dated);
        expect(command.includes('Load No reading')).toBe(!dated);
        expect(drawn > 0).toBe(dated);
    });

    test('every bar of a card keeps a width on a phone', async () => {
        // Given - the Command post as wide as a phone, with several cards of sixty bars
        const page = hosted(post, '#/overview', { fleet: fleetAt('low', true) });
        let widths: number[] = [];
        await component.render(
            <div style={{ width: 390 }}>
                <Overlaying seen={[]}>{page}</Overlaying>
            </div>,
            async (visitor) => {
                await visitor.see(heading('Devices'));
                widths = [...document.querySelectorAll('.reading .spark i')].map(
                    (bar) => bar.getBoundingClientRect().width,
                );
            },
        );

        // Then - the load as much as the memory
        expect(widths.length).toBeGreaterThanOrEqual(120);
        expect(Math.min(...widths)).toBeGreaterThan(0.5);
    });

    test('a refresh keeps the chart for its quick wait, and gives it up once the wait is slow', () => {
        // Given - a first wait, an answer, a quick refresh, then a refresh that never answers
        const answer = { at: NOW, kept: false, kind: 'read', value: UNSERVED } as const;
        const slow = { kind: 'waiting', retry: () => undefined } as const;
        const lost = { kind: 'unread', said: 'No response.' } as const;
        const told = [{ kind: 'waiting' }, answer, { kind: 'waiting' }, answer] as const;
        const usage: Fleet['usage'] = () => (receive) => {
            for (const read of [...told, { kind: 'waiting' } as const, slow, lost]) {
                receive(read);
            }
            return () => undefined;
        };

        // When - a chart follows it
        const heard: string[] = [];
        historyOf(
            { ...fixture('real'), usage },
            { id: 'This Mac', metric: 'cpu' },
        )((read) => {
            heard.push(read.kind === 'waiting' && read.retry ? 'slow' : read.kind);
        });

        // Then - only the first wait and the slow one reach it, never the moment of a refresh
        expect(heard).toStrictEqual(['waiting', 'read', 'read', 'slow', 'unread']);
    });

    test.each([
        ['a minute', [60, 60, 60], 123, 125],
        ['five minutes', [300, 300, 300], 363, 365],
        ['a minute before a night asleep', [60, 60, 28_800], 123, 125],
        ['an hour', [3600, 3600, 3600], 663, 665],
    ] as const)(
        'a figure sampled every %s lasts until its next one is late',
        (_, gaps, on, off) => {
            // Given - the last sample at the clock, the others spaced before it
            let at = NOW;
            const dates = [NOW];
            for (const gap of gaps.toReversed()) {
                at -= gap * 1000;
                dates.unshift(at);
            }
            const samples = dates.map((one) => ({ at: new Date(one).toISOString(), busy: 12 }));
            const value = seriesOf({ samples, cores: 8 }, 'cpu') ?? UNSERVED;
            const read = { at: NOW, kept: false, kind: 'read', value } as const;

            // Then - one interval, one poll and a slow answer, with a bound a sleep or a rare sample cannot pass
            const seen = [on, off].map((after) => latest(observed(read, NOW + after * 1000)));
            expect(seen).toStrictEqual([12, undefined]);
        },
    );

    test('three separate peaks cannot combine into a warning', () => {
        // Given - sixty pairs ending with alternating spikes and low readings
        const samples = history('low').samples.map((sample, index) => ({
            ...sample,
            busy: index % 2 === 0 ? 170 : 12,
        }));
        const cpu = seriesOf({ samples, cores: 8 }, 'cpu');
        // Then - every bucket peaks above capacity, none contains a sustained overload
        expect(cpu?.bars).toStrictEqual(Array.from({ length: 60 }, () => 170));
        expect(cpu?.high).toBeUndefined();
        expect(cpuOf(cpu)?.strain).toBe('Calm');
    });

    test.each([
        [[101, 100, 170], false],
        [[200, 200], false],
        [[101, 102, 103], true],
        [[150, 170, undefined, 130], false],
        [[180, 170, 160, 50], false],
    ] as const)('sustained load from %j', (values, high) => {
        // Given - consecutive raw readings with known processor count
        const samples = values.map((busy, i) => ({
            at: new Date(NOW + i * 30_000).toISOString(),
            busy,
        }));
        // Then - only three successive readings above capacity warn
        expect(cpuOf(seriesOf({ cores: 8, samples }, 'cpu'))?.strain === 'Overloaded').toBe(high);
        expect(cpuOf(seriesOf({ samples }, 'cpu'))?.strain).not.toBe('Overloaded');
    });

    test('the tallest bar is never the quiet one: what stands over the line is tinted, what lasted is tinted whole', () => {
        // Given - a lone peak of 243%, then a run of three just over the line, two samples to a bar
        const series = run([40, 40, 243, 40, 104, 105, 106, 50]);
        if (series === undefined) {
            throw new Error('a series');
        }

        // Then - the peak is tinted from the line up, the run whole, and the rest is not
        const bars = sparkOf(series, true);
        expect(bars.map((bar) => bar.tint)).toStrictEqual([undefined, 'peak', 'hi', 'hi']);
        expect(bars.map((bar) => barStyle(bar))[1]).toMatchObject({ '--line': '41.15%' });
        expect(sparkOf(series, false).every((bar) => bar.tint === undefined)).toBe(true);
    });

    test('an overload is the word of the engine, then its need, then three samples over capacity', () => {
        // Given - the same busy minutes, judged by an engine, by its need, and by neither
        const busy = [95, 96, 97];

        // Then - its verdict wins over both the need and the samples
        expect([
            strainOf(run(busy, { limit: 90, overloaded: true })),
            strainOf(run([120, 130, 140], { limit: 200, overloaded: false }), true),
            strainOf(run(busy), true),
            strainOf(run(busy)),
            strainOf(run([120, 130, 140])),
        ]).toStrictEqual(['Overloaded', 'Busy', 'Overloaded', 'Busy', 'Overloaded']);
    });

    test.each([
        [[12, 14], {}, 'No verdict yet'],
        [[12, 14], { limit: 90 }, 'No verdict yet'],
        [[12, undefined, 14], { limit: 90 }, 'No verdict yet'],
        [[12, 13, 14], {}, 'Calm'],
        [[12, 13, 14], { cores: undefined }, 'No verdict yet'],
        [[92, 93, 94], { limit: 90, overloaded: true }, 'Overloaded'],
        [[12, 14], { limit: 90, overloaded: false }, 'Calm'],
    ] as const)('%j read with %j is said %s', (values, words, said) => {
        // Given - samples of a small load, one of them perhaps never read
        const samples = values.map((busy, i) => ({
            at: new Date(NOW + i * 30_000).toISOString(),
            ...(busy === undefined ? { unread: 'no answer' } : { busy }),
        }));

        // Then - calm only once somebody can judge it, and the figure is kept either way
        const load = cpuOf(seriesOf({ cores: 8, samples, ...words }, 'cpu'));
        expect([load?.strain, load?.value]).toStrictEqual([said, values.at(-1)]);
    });

    test('an overload the engine finds under 100% is drawn whole, as its legend says', () => {
        // Given - three samples over a limit of 90, none over 100
        const series = run([40, 92, 93, 94], { limit: 90, overloaded: true });

        // Then - the run is marked, and what came before it is not
        expect(series?.high).toStrictEqual([1, 2, 3]);
    });

    test('an overload says since when, unless it was there before the history', () => {
        // Given - a run that began three minutes ago, one with no beginning, and none at all
        const said = [
            run([50, 91, 95, 96, 97], { limit: 90, overloaded: true }),
            run([120, 130, 140]),
            run([50, 60, 70]),
        ].map((series) => sinceOf(series, NOW));

        // Then - the hour of its first sample, or nothing
        expect(said[0]).toMatch(/^Since \d\d:57$/u);
        expect(said.slice(1)).toStrictEqual([undefined, undefined]);
    });
});
