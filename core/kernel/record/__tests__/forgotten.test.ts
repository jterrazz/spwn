import { background } from '../../confirmation/context.ts';
import { Document, label, nonEmpty, object, required, string } from '../../schema/schema.ts';
import { forgettingEach, forgotten, isCreation, unnamedIn } from '../forgotten.ts';
import type { Unnamed } from '../forgotten.ts';
import { inProcess } from '../process.ts';
import { declare, kept, refillable } from '../record.ts';

const says = required(string(nonEmpty()), 'what it says', label);

const described = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says }),
});

const encoder = new TextEncoder();
const decoder = new TextDecoder();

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

    test('a creation forgotten has the id it was made under taken out of every document that names it inside, each row as its store says: rewritten, deleted or left', async () => {
        // Given - a store whose documents name machines inside them, rows naming `dev`, `lab` and `dev-2`
        const shelf = inProcess();
        const context = background();
        const asked: string[] = [];
        const named: Unnamed = {
            row: (key, document, id) => {
                asked.push(`${key} ${id}`);
                const said = decoder.decode(document);
                if (said === id) {
                    return null;
                }
                const left = said.split(',').filter((one) => one !== id);
                return left.length === said.split(',').length
                    ? undefined
                    : encoder.encode(left.join(','));
            },
            store: 'probe.grants',
        };
        for (const [key, document] of [
            ['book', 'dev,lab,dev-2'],
            ['dev', 'dev'],
            ['lab', 'lab'],
        ] as const) {
            await shelf.put(context, named.store, key, encoder.encode(document));
        }

        // When - the creation of `dev` is forgotten, then This Mac and a bare name
        const counts = [await unnamedIn([named], shelf, context, 'dev@20261207T145131Z')];
        const askedOfDev = [...new Set(asked)];
        asked.splice(0);
        counts.push(
            await unnamedIn([named], shelf, context, 'this-mac'),
            await unnamedIn([named], shelf, context, 'dev'),
        );
        const rows = await shelf.all(context);

        // Then - the book lost `dev` alone, dev's row went, lab's is left; This Mac and a name are asked of no row
        expect([counts, askedOfDev, asked]).toStrictEqual([
            [2, 0, 0],
            ['book dev', 'dev dev', 'lab dev'],
            [],
        ]);
        expect(rows.map((row) => `${row.key} ${decoder.decode(row.document)}`)).toStrictEqual([
            'book lab,dev-2',
            'lab lab',
        ]);
    });

    test('a document rewritten is read again as it is rewritten: a grant written since it was listed is kept', async () => {
        // Given - a book naming dev and lab, into which ci is written once the forgetting first read it
        const shelf = inProcess();
        const context = background();
        let reads = 0;
        const named: Unnamed = {
            row: (key, document, id) => {
                reads += 1;
                if (reads === 1) {
                    shelf.plant('probe.grants', key, encoder.encode('dev,lab,ci'));
                }
                const said = decoder.decode(document).split(',');
                return said.includes(id)
                    ? encoder.encode(said.filter((one) => one !== id).join(','))
                    : undefined;
            },
            store: 'probe.grants',
        };
        shelf.plant(named.store, 'book', encoder.encode('dev,lab'));

        // When - the creation of `dev` is forgotten
        await unnamedIn([named], shelf, context, 'dev@20261207T145131Z');
        const [book] = await shelf.get(context, named.store, 'book');

        // Then - dev went, and ci, written meanwhile, stays
        expect(decoder.decode(book)).toBe('lab,ci');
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
