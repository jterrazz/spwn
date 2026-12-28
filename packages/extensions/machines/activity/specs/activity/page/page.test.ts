import { background, newMachine } from '@spwn/core/engine/extensiontest';
import { thisMac } from '@spwn/core/extension';
import { settled } from '@spwn/test/double';

import { at } from '../../../__tests__/activity/clock.ts';
import { beat, drawing, fresh, job, over, shown } from '../../../__tests__/activity/world.ts';
import { activity } from '../../../extension.ts';
import { page } from '../../../internal/infrastructure/page/activity.ts';

const tiles =
    '{"kind":"tiles","tiles":[' +
    '{"line":"","reads":{"kind":"amount","amount":{"unit":"percent","value":20}},"series":{"ceiling":100,"measure":1,"points":[50,80,20]},"title":"CPU"},' +
    '{"line":"","reads":{"kind":"amount","amount":{"of":3.8,"unit":"GB","value":0.8}},"series":{"ceiling":3.8,"measure":2,"points":[0.8,0.8,0.8]},"title":"Memory"},' +
    '{"line":"","reads":{"kind":"amount","amount":{"note":"written","unit":"MB/s","value":2}},"series":{"ceiling":12,"measure":3,"points":[12,2]},"title":"Disk"},' +
    '{"line":"","reads":{"kind":"amount","amount":{"note":"in","unit":"MB/s","value":0.5}},"series":{"ceiling":3,"measure":4,"points":[2.1,0.5]},"title":"Network"}]}';

const machines =
    '{"kind":"table","columns":["Machine","Kind","CPU","Memory","State"],"none":"No Mac is listed.","rows":[[' +
    '{"kind":"named","label":"dev","mark":"blue","nested":true,"opens":"machine/dev"},' +
    '{"kind":"text","quiet":true,"text":"Linux workspace · on This Mac"},' +
    '{"kind":"spark","amount":{"unit":"percent","value":20},"series":{"ceiling":100,"measure":1,"points":[50,80,20]}},' +
    '{"kind":"meter","amount":{"of":3.8,"unit":"GB","value":0.8},"measure":2},' +
    '{"kind":"badge","text":"Running","tone":"ok"}]],"title":"By machine"}';

const processes =
    '{"kind":"table","columns":["Process","Machine","CPU","Memory"],"none":"No process is listed.","rows":[],"title":"Busiest"}';

const spans =
    '{"options":[{"id":"6m","label":"6 min"},{"id":"1h","label":"1 h"},{"id":"24h","label":"24 h"}],"picked":"1h"}';

describe('page', () => {
    afterEach(settled);

    test("testThePageIsTheDocumentTheDesktopDraws: four tiles, CPU and memory with their series, the disk and the network in megabytes a second with the series of their rates; the machine's row, which opens its place; no process; the span picked", async () => {
        // Given - three samples of a machine, and a page that is drawn from what was kept
        const e = activity();
        const want =
            `{"blocks":[${tiles},${machines},${processes}],` +
            '"none":"What a machine reports appears here as soon as it does.","says":"dev · last 1 h",' +
            `"span":${spans}}`;

        // When - it is drawn over an hour
        const { linux } = fresh();
        const dev = newMachine('dev', e);
        for (const [second, load] of [
            [0, 1],
            [60, 1.6],
            [600, 0.4],
        ] as const) {
            await linux.hosted(beat(e, dev, { load, second, system: linux }));
        }
        const got = await linux.hosted(drawing(e, dev, '1h'));

        // Then - it is the document, in the demo's shape, and the reading ran no program
        expect([got.document, got.ran]).toStrictEqual([want, []]);
    });

    test("testThisMacIsDrawnAsTheComputerItself: this Mac's row is marked a Mac, at the top of the tree, online, and opens its own place; with one sample, the disk and the network have no rate yet and say so", async () => {
        // Given - this Mac
        const e = activity();

        // When - it is sampled once, and its page is drawn
        const { mac } = fresh();
        const here = newMachine(thisMac, e).on(over(mac, 'macos'));
        await mac.hosted(job(e).run(background(), here, at(0)));
        const got = await mac.hosted(drawing(e, here, '6m'));

        // Then - it is the computer itself
        const held = [
            '{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Disk"}',
            '{"line":"","reads":{"kind":"said","words":"Not read"},"title":"Network"}',
            '[{"kind":"named","label":"This Mac","mark":"mac","nested":false,"opens":"machine/This Mac"},{"kind":"text","quiet":true,"text":"This Mac · macOS"},',
            '{"kind":"badge","text":"Online","tone":"ok"}]]',
        ];
        expect(held.filter((want) => !got.document.includes(want))).toStrictEqual([]);
    });

    test('testThePageIsTheDocumentTheDesktopDraws: a machine never sampled draws no block, only the words that say its figures appear as soon as it reports them', () => {
        // Given - what `activity.show` answered of a machine never sampled
        const answered = '{"machine":"idle","span":"6m","samples":[],"rates":[]}';

        // When - its page is drawn
        const drawn = JSON.stringify(page(answered));

        // Then - it holds no block, and says the machine and the span
        expect(drawn).toBe(
            `{"blocks":[],"none":"What a machine reports appears here as soon as it does.","says":"idle · last 6 min","span":${spans.replace('"1h"}', '"6m"}')}}`,
        );
    });

    test('the page of every machine is read under the span picked, a scope that lists no machine included', () => {
        // Given - the page of every machine, handed a scope of no machine read under each span
        const e = activity();

        // When - it is drawn under 1 h, under 24 h, and under no span picked
        const drawn = ['1h', '24h', ''].map((span) =>
            shown(e).every?.(`{"scope":"all","span":"${span}","rows":[]}`),
        );

        // Then - each says and picks the span it was read under, six minutes when none was picked
        expect(drawn.map((one) => [one?.says, one?.span?.picked])).toStrictEqual([
            ['All machines · last 1 h', '1h'],
            ['All machines · last 24 h', '24h'],
            ['All machines · last 6 min', '6m'],
        ]);
    });

    test('testEveryMachineIsOneRowOfByMachine: each machine of the scope is its own row, one never sampled or never read says so, and the tiles are the figures of the first machine read', async () => {
        // Given - the page of every machine, handed what a scope of three machines answered
        const e = activity();
        const { linux } = fresh();
        const dev = newMachine('dev', e);
        await linux.hosted(beat(e, dev, { load: 1, second: 0, system: linux }));
        await linux.hosted(beat(e, dev, { load: 1.6, second: 60, system: linux }));
        const asked = e.calls?.[0]?.(dev).invoke(background(), '{"span":"1h"}');
        const answered = await linux.hosted(Promise.resolve(asked));
        const idle = '{"machine":"idle","span":"1h","samples":[],"rates":[]}';
        const rows = [
            `{"target":"dev","answer":${JSON.stringify(answered)}}`,
            `{"target":"idle","answer":${idle}}`,
            '{"target":"gone","missed":{"why":"the machine does not answer"}}',
        ];

        // When - it is drawn
        const document = shown(e).every?.(`{"scope":"all","rows":[${rows.join(',')}]}`);
        const drawn = JSON.stringify(document);

        // Then - it says the figures of the first machine read, and one row each
        expect(document?.says).toBe('All machines · the figures of dev · last 1 h');
        expect(document?.scope?.options.map((one) => one.id)).toStrictEqual([
            'all',
            'dev',
            'idle',
            'gone',
        ]);
        expect(
            ['"never sampled"', '"the machine does not answer"'].filter(
                (words) => !drawn.includes(words),
            ),
        ).toStrictEqual([]);
    });
});
