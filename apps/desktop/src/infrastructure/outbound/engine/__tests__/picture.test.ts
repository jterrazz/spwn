import { describe, expect, test } from 'vitest';

import { servedOf } from '../../../../application/fleet/read.ts';
import type { Picture } from '../../../../application/gateway/shell.ts';
import { changed, clock, FLEET, heard, holding, last, line } from '../fleet/__tests__/bench.ts';
import { engineFleet } from '../fleet/fleet.ts';

const AT = Date.parse('2026-12-13T09:00:00Z');
const secret = { machines: [{ ...FLEET.machines[1], account: 'ada@example.com', token: 't' }] };

// value: the text one Mac keeps, how often it was written, and the page's close.
function paper(first?: string) {
    const texts = first === undefined ? [] : [first];
    const closes = new Set<() => void>();
    return {
        close: () => {
            for (const one of closes) {
                one();
            }
        },
        on: (build = 'b1'): Picture => ({
            build,
            closing: (then) => {
                closes.add(then);
                return () => {
                    closes.delete(then);
                };
            },
            keep: (text) => {
                texts.push(text);
            },
            kept: () => texts.at(-1),
        }),
        texts,
    };
}

const kept = (build = 'b1', machines: unknown = FLEET.machines) =>
    JSON.stringify({ at: AT, build, machines });

function opened(picture: Picture) {
    const engine = holding();
    const fleet = engineFleet({ picture, timer: clock(), transport: engine.transport });
    const reads = heard(fleet.devices);
    const drawn = () => {
        const read = last(reads);
        return read?.kind === 'read'
            ? {
                  at: read.at,
                  kept: read.kept,
                  names: servedOf(read.value.find((one) => one.local)?.machines)?.map(
                      ({ name }) => name,
                  ),
              }
            : undefined;
    };
    return { drawn, engine };
}

describe('picture', () => {
    test('the last list is drawn before any answer, with its own date, never as now', () => {
        // Given - a list this build kept an hour ago, and an engine that says nothing
        const { drawn } = opened(paper(kept()).on());

        // Then - its machines are drawn, dated
        expect(drawn()).toStrictEqual({
            at: AT,
            kept: true,
            names: ['domekitchen-linux', 'tmp-bench9'],
        });
    });

    test('a list of another build, too long, of tomorrow or unreadable is not drawn', () => {
        // Given - each of them
        const long = Array.from({ length: 2000 }, (_, at) => ({
            ...FLEET.machines[1],
            id: `m${at}`,
        }));
        const texts = [
            kept('b0'),
            kept('b1', long),
            JSON.stringify({ at: AT * 2, build: 'b1', machines: FLEET.machines }),
            kept('b1', 'none'),
            '{',
        ];

        // Then - none is
        expect(texts.map((text) => opened(paper(text).on()).drawn())).toStrictEqual(
            texts.map(() => undefined),
        );
    });

    test('it holds only what a row draws', () => {
        // Given - an engine that answers a machine with more than a row draws
        const sheet = paper();
        const { engine } = opened(sheet.on());
        engine.of('machines.list')[0]?.tell(line({ answer: secret }));
        const [text = ''] = sheet.texts;

        // Then - one text, without the rest
        expect(sheet.texts).toHaveLength(1);
        expect(JSON.parse(text)).toStrictEqual({
            at: Date.parse('2026-12-13T10:00:00Z'),
            build: 'b1',
            machines: [FLEET.machines[1]],
        });
    });

    test('a machine deleted is gone from it at once, so an app that is killed draws it no more', async () => {
        // Given - the list this build kept, told again as it was
        const sheet = paper(kept());
        const { engine } = opened(sheet.on());
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        await changed(engine, 'machines.list', { answer: FLEET });
        const same = sheet.texts.length;

        // When - a machine is deleted, and nothing closes the page
        const machines = FLEET.machines.filter((_, at) => at !== 2);
        await changed(engine, 'machines.list', { answer: { machines } });

        // Then - nothing was written for the same list, and one text once it changed
        expect([same, sheet.texts.length]).toStrictEqual([1, 2]);
        expect(opened(sheet.on()).drawn()).toMatchObject({ names: ['domekitchen-linux'] });
    });
});
