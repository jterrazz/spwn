import { countsOf, loosened } from './__setup__/ceilings.ts';
import { raisesOf } from './__setup__/raised.ts';
import { written } from './__setup__/tree.ts';

describe('raised', () => {
    test('an API number rises by one alone, and only by a line of raised.txt that cites the ruling', () => {
        // Given - the API raised by one, then by two, each with its line; and a file with a line that cites nothing
        const base = countsOf(written).counts;
        const once = countsOf(written.replace('api ceiling 31', 'api ceiling 32')).counts;
        const twice = countsOf(written.replace('api ceiling 31', 'api ceiling 33')).counts;
        const read = raisesOf(
            'api 32 raised by PLAN-TS amendment 143 (a)\napi 33 raised by PLAN-TS amendment 144\nplugin-api 8 raised by a reader\n',
        );

        // Then - the one rise cited passes, the rise by two does not, nor one with no line, and the uncited line is refused
        expect([
            loosened(base, once, new Set(['api']), read.raised),
            loosened(base, twice, new Set(['api']), read.raised),
            loosened(base, once, new Set(['api'])),
            read.refused,
        ]).toStrictEqual([
            [],
            ['the ceiling of api rose from 31 to 33'],
            ['the ceiling of api rose from 31 to 32'],
            [
                'raised.txt:3: `plugin-api 8 raised by a reader` is no `<api> <number> raised by <amendment or DECISIONS section>`',
            ],
        ]);
    });
});
