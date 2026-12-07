import { background } from '../../confirmation/context.ts';
import { Document, label, nonEmpty, object, required, string } from '../../schema/schema.ts';
import { forgettingEach, forgotten, isCreation } from '../forgotten.ts';
import { inProcess } from '../process.ts';
import { declare, kept, refillable } from '../record.ts';

const says = required(string(nonEmpty()), 'what it says', label);

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says }),
});

const encoder = new TextEncoder();

// value: a store about machines keyed `<thing> on <creation>`, one keyed by the creation alone, and one about none.
const installs = declare('probe.installs', kept, described, (key) =>
    key.slice(key.indexOf(' on ') + ' on '.length),
);
const histories = declare('probe.histories', refillable, described, (key) => key);
const sources = declare('probe.sources', kept, described);

describe('forgotten', () => {
    test('a creation is an id, an @, then when it was made, or This Mac: a name or a bare id is none', () => {
        // Given - words that name machines
        const words = [
            'dev@20261207T145131Z',
            'this-mac',
            'dev',
            'This Mac',
            'dev@',
            '@2026',
            'Dev@2026',
        ];

        // When - each is judged
        const judged = words.map((one) => isCreation(one));

        // Then - only the creations are
        expect(judged).toStrictEqual([true, true, false, false, false, false, false]);
    });

    test('a creation forgotten loses every row the stores about machines keep of it, and no other row', async () => {
        // Given - rows of `dev` made twice, of `lab`, and of a store about no machine
        const shelf = inProcess();
        const context = background();
        const document = encoder.encode('{"kind":"probe","says":"x"}');
        for (const [store, key] of [
            [installs.name, 'zed on dev@20261207T145131Z'],
            [installs.name, 'zed on dev@20261201T000000Z'],
            [installs.name, 'zed on lab@20261207T145131Z'],
            [histories.name, 'dev@20261207T145131Z'],
            [histories.name, 'this-mac'],
            [sources.name, 'dev@20261207T145131Z'],
        ] as const) {
            await shelf.put(context, store, key, document);
        }

        // When - the first creation of `dev` is forgotten, then This Mac, then a bare name
        const counts = [
            await forgotten([installs, histories, sources], shelf, context, 'dev@20261207T145131Z'),
            await forgotten([installs, histories, sources], shelf, context, 'this-mac'),
            await forgotten([installs, histories, sources], shelf, context, 'lab'),
        ];
        const rows = await shelf.all(context);
        const left = rows.map((row) => `${row.store} ${row.key}`);

        // Then - its two rows went, This Mac and a bare name forget nothing, and every other row stands
        expect(counts).toStrictEqual([2, 0, 0]);
        expect(left).toStrictEqual([
            'probe.histories this-mac',
            'probe.installs zed on dev@20261201T000000Z',
            'probe.installs zed on lab@20261207T145131Z',
            'probe.sources dev@20261207T145131Z',
        ]);
    });

    test('each forgetting is tried whatever the others did, and every cause is thrown once', async () => {
        // Given - three forgettings, the first and the last refusing, and none for a brick that keeps nothing
        const asked: string[] = [];
        const refusing = (cause: string) => async (_context: unknown, creation: string) => {
            asked.push(`${cause} ${creation}`);
            await Promise.reject(new Error(cause));
        };
        const keeping = async (_context: unknown, creation: string) => {
            asked.push(`kept ${creation}`);
            await Promise.resolve();
        };
        const forget = forgettingEach([
            refusing('settings'),
            undefined,
            keeping,
            refusing('memory'),
        ]);

        // When - a creation is forgotten
        const thrown = await forget(background(), 'dev@20261207T145131Z').then(
            () => '',
            (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );

        // Then - all three were asked, in order, and both causes are named
        expect([asked, thrown]).toStrictEqual([
            [
                'settings dev@20261207T145131Z',
                'kept dev@20261207T145131Z',
                'memory dev@20261207T145131Z',
            ],
            'settings; memory',
        ]);
    });
});
