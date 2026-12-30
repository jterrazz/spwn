import { describe, expect, test } from 'vitest';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { changed, eyes, heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const GB = 1024 ** 3;

describe('series', () => {
    test('activity.show serves the usage series: how busy it was and the memory it held, a sample never read a gap', () => {
        // Given - an engine that knows domekitchen-linux
        const { engine, fleet } = told();
        const samples = [
            { at: '2026-12-13T09:57:00Z', busy: 12, memory: { total: 16 * GB, used: 4 * GB } },
            { at: '2026-12-13T09:58:00Z', unread: 'the machine did not answer' },
            { at: '2026-12-13T09:59:00Z', busy: 140, memory: { total: 16 * GB, used: 8 * GB } },
        ];
        const answer = { machine: 'domekitchen-linux', rates: [], samples, span: '6m' };

        // When - its CPU then its memory are read over six minutes
        const cpu = heard(fleet.usage('m1', 'cpu', '6m'));
        engine.of('activity.show')[0]?.tell(line({ answer }));
        const memory = heard(fleet.usage('m1', 'memory', '6m'));
        expect(engine.of('activity.show')).toHaveLength(1);

        // Then - asked by its span; the gap named, never a zero; the same capacity scale for every reading
        expect(engine.of('activity.show')[0]?.input).toStrictEqual({ machine: 'm1', span: '6m' });
        const [at, every, gaps] = [Date.parse('2026-12-13T09:59:00Z'), 60_000, [1]];
        const load = {
            bars: [12, 12, 140],
            every,
            gaps,
            max: 300,
            sample: { at, unjudged: true, value: 140 },
        };
        const ram = { bars: [4, 4, 8], every, gaps, max: 16, sample: { at, value: 8 } };
        expect([valueOf(last(cpu)), valueOf(last(memory))]).toStrictEqual([load, ram]);
    });

    test('one sample over the limit of the engine is no overload when it says so, and neither is a run it does not find', () => {
        // Given - a load of 154 read once under a limit of 90, then three over capacity under a limit of 200
        const { engine, fleet } = told();
        const answers = [
            { busy: [154], limit: 90 },
            { busy: [50, 140, 150, 154], limit: 200 },
        ];
        const reads = answers.map(({ busy, limit }, index) => {
            const all = heard(fleet.usage('m1', 'cpu', index === 0 ? '6m' : '1h'));
            engine.of('activity.show')[index]?.tell(
                line({
                    answer: {
                        cores: 16,
                        limit,
                        now: 154,
                        overloaded: false,
                        rates: [],
                        samples: busy.map((value, minute) => ({
                            at: `2026-12-13T09:5${String(minute)}:00Z`,
                            busy: value,
                        })),
                    },
                }),
            );
            return valueOf(last(all));
        });

        // Then - its word is kept, no run is marked as lasting, and none has a beginning
        expect(
            reads.map((read) =>
                isUnserved(read)
                    ? undefined
                    : [read.sample?.overloaded, read.high, read.sample?.since],
            ),
        ).toStrictEqual([
            [false, undefined, undefined],
            [false, undefined, undefined],
        ]);
    });

    test('a day of samples is drawn in sixty bars, each the peak of its minutes', () => {
        // Given - an engine that kept a day of samples, one a minute
        const { engine, fleet } = told();
        const samples = Array.from({ length: 1440 }, (_, at) => ({
            at: '2026-12-13T09:59:00Z',
            busy: at % 24 === 23 ? 90 : 10,
        }));

        // When - its CPU is read over a day
        const cpu = heard(fleet.usage('m1', 'cpu', '24h'));
        engine
            .of('activity.show')[0]
            ?.tell(line({ answer: { machine: 'x', rates: [], samples, span: '24h' } }));

        // Then - sixty bars, each its bucket's peak
        const series = valueOf(last(cpu));
        if (isUnserved(series)) {
            throw new Error('served');
        }
        expect([series.bars.length, new Set(series.bars)]).toStrictEqual([60, new Set([90])]);
    });

    test('a lasting load marks every bar it crosses, including the last without a verdict', () => {
        // Given - two minutes per bar, a gap between short peaks and a run through the end
        const { engine, fleet } = told();
        const samples = Array.from({ length: 120 }, (_, minute) => {
            if (minute === 5 || minute === 6) {
                return { unread: 'the machine did not answer' };
            }
            return { busy: minute === 3 || minute === 9 ? 100 : 151 };
        });
        const cpu = heard(fleet.usage('m1', 'cpu', '24h'));
        engine.of('activity.show')[0]?.tell(line({ answer: { cores: 4, samples } }));

        // Then - the first three minutes span two bars and the last run starts at bar five
        const series = valueOf(last(cpu));
        if (isUnserved(series)) {
            throw new Error('served');
        }
        expect(series.high).toStrictEqual([0, 1, ...Array.from({ length: 55 }, (_, i) => i + 5)]);
        expect(series.sample?.high).toBe(true);
    });

    test('one activity read serves both graphs, and what the engine tells next redraws both', async () => {
        // Given - concurrent charts of the same machine
        const { engine, fleet, timer } = told();
        const cpu = heard(fleet.usage('m1', 'cpu', '1h'));
        const memory = heard(fleet.usage('m1', 'memory', '1h'));
        const size = { total: 16 * 1024 ** 3, used: 4 * 1024 ** 3 };
        engine
            .of('activity.show')[0]
            ?.tell(
                line({ answer: { cores: 18, samples: [{ busy: 182, memory: size }], disk: size } }),
            );
        // Then - busy is already a share of the whole machine, including queued work
        expect(engine.of('activity.show')).toHaveLength(1);
        expect(valueOf(last(cpu))).toMatchObject({
            bars: [182],
            max: 300,
            cores: 18,
            disk: { free: 12, total: 16 },
        });
        expect(valueOf(last(memory))).toMatchObject({ bars: [4] });
        timer.pass(600_000);
        await changed(engine, 'activity.show', {
            answer: { cores: 18, samples: [{ busy: 90, memory: { ...size, used: 0 } }] },
        });
        expect(engine.of('activity.show')).toHaveLength(1);
        expect([valueOf(last(cpu)), valueOf(last(memory))]).toMatchObject([
            { bars: [90] },
            { bars: [0] },
        ]);
    });

    test('a hidden window reads neither Load nor Memory, and once for both when it is shown', () => {
        // Given - the same linked reader feeding both graphs
        const { see, visibility } = eyes();
        const { engine, fleet, timer } = told(visibility);
        const stopCpu = fleet.usage('m1', 'cpu', '1h')(() => undefined);
        const stopMemory = fleet.usage('m1', 'memory', '1h')(() => undefined);
        const answer = line({ answer: { samples: [{ busy: 101, cores: 18 }] } });
        engine.of('activity.show')[0]?.tell(answer);

        // When - the window is hidden for two minutes and shown before both charts close
        const requests = () => engine.of('activity.show').map(({ input }) => input);
        see(false);
        timer.pass(120_000);
        const hidden = requests();
        see(true);
        const shown = requests();
        engine.of('activity.show')[1]?.tell(answer);
        stopCpu();
        stopMemory();
        timer.pass(60_000);

        // Then - the same hour is read once on wake, never in the background or after release
        const hour = { machine: 'm1', span: '1h' };
        expect(hidden).toStrictEqual([hour]);
        expect(shown).toStrictEqual([hour, hour]);
        expect(requests()).toStrictEqual([hour, hour]);
    });
});
