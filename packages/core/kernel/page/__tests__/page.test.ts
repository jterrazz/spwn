import {
    ask,
    asks,
    brief,
    briefs,
    browser,
    card,
    document,
    empty,
    measured,
    meter,
    named,
    notice,
    open,
    option,
    pick,
    quantity,
    said,
    sound,
    table,
    text,
    tile,
    tiles,
    twig,
    words,
} from '../page.ts';
import type { Block, Briefs, Browser, Document, Open, Table } from '../page.ts';
import { off } from './__setup__/wire.ts';

type Emptiable = Briefs | Browser | Document | Table;

const row = [[text({ text: 'dev' })]];

const holders: readonly (readonly [string, Emptiable, boolean])[] = [
    ['a page with no block', document(), true],
    ['a page with a block', document({ blocks: [words({ text: 'hi' })] }), false],
    ['briefs with none', briefs(), true],
    ['briefs with one', briefs({ briefs: [brief({ title: 'Lamp' })] }), false],
    ['a table with no row', table(), true],
    ['a table with a row', table({ rows: row }), false],
    ['a browser with no row', browser(), true],
    ['a browser with a row', browser({ rows: [twig({ label: 'src' })] }), false],
];

const whole = quantity({ of: 32, unit: 'GB', value: 21.4 });

const clean = ask({
    arguments: { 'older-than': '30d' },
    call: 'disk.clean',
    label: 'Clean',
    target: 'dev',
    weight: 'primary',
});

const nearlyFull = notice({
    action: open({ label: 'See it', page: 'machine/disk', weight: 'plain' }),
    detail: 'dev has 2 GB left.',
    title: 'Nearly full',
    tone: 'warn',
});

const used = tile({ line: 'normal', reads: measured({ amount: whole }), title: 'Used' });
const images = tile({ reads: said({ words: 'not read' }), title: 'Images' });

const machine = [
    named({ label: 'dev', mark: 'machine' }),
    text({ quiet: true, text: '2 GB' }),
    meter({ amount: whole, measure: 1, whole: true }),
];

const machines = table({
    columns: ['Name', 'Free', 'Disk'],
    none: 'No machine.',
    rows: [machine],
    title: 'Machines',
});

const written = document({
    actions: [clean],
    blocks: [
        nearlyFull,
        tiles({ tiles: [used, images] }),
        briefs({ none: 'Nothing else.' }),
        machines,
    ],
    says: 'What the disk of each machine holds.',
    span: pick({ options: [option({ id: 'day', label: 'Day' })], picked: 'day' }),
});

const wanted =
    '{"actions":[{"kind":"call","arguments":{"older-than":"30d"},"asks":{"kind":"none"},"call":"disk.clean","label":"Clean","target":"dev","weight":"primary"}],' +
    '"blocks":[' +
    '{"kind":"notice","action":{"kind":"open","label":"See it","page":"machine/disk","weight":"plain"},"detail":"dev has 2 GB left.","title":"Nearly full","tone":"warn"},' +
    '{"kind":"tiles","tiles":[{"line":"normal","reads":{"kind":"amount","amount":{"of":32,"unit":"GB","value":21.4}},"title":"Used"},{"line":"","reads":{"kind":"said","words":"not read"},"title":"Images"}]},' +
    '{"kind":"briefs","briefs":[],"none":"Nothing else."},' +
    '{"kind":"table","columns":["Name","Free","Disk"],"none":"No machine.","rows":[[{"kind":"named","label":"dev","mark":"machine","nested":false},{"kind":"text","quiet":true,"text":"2 GB"},{"kind":"meter","amount":{"of":32,"unit":"GB","value":21.4},"measure":1,"whole":true}]],"title":"Machines"}],' +
    '"says":"What the disk of each machine holds.","span":{"options":[{"id":"day","label":"Day"}],"picked":"day"}}';

function paged(blocks: readonly Block[]): Document {
    return document({ blocks, says: 'It.' });
}

function opening(label: string, page: string): Open {
    return open({ label, page, weight: 'plain' });
}

const distance = off(quantity({ unit: 'GB' }), { unit: 'furlongs' });
const furlongs = tile({ reads: measured({ amount: distance }), title: 'Used' });

const columns = ['Name', 'Free'];
const none = 'No machine.';
const weightRefusal = 'has a weight that is none of [danger plain primary]';

const unsound: readonly (readonly [string, Document, string])[] = [
    ['no sentence', document(), 'the page does not say its sentence'],
    [
        'a tone of no list',
        paged([off(notice({ title: 'Full', tone: 'plain' }), { tone: 'red' })]),
        'block 1: a notice has no title, or a tone that is none of [bad busy new ok plain warn]',
    ],
    [
        'a row too short',
        paged([table({ columns, none, rows: row, title: 'Machines' })]),
        'block 1: row 1 of the table "Machines" holds 1 cells for 2 columns',
    ],
    [
        'a unit of no list',
        paged([tiles({ tiles: [furlongs] })]),
        'block 1: an amount is in the unit "furlongs", which is none of [B cores count days GB h KB MB MB/s min ms percent s TB]',
    ],
    [
        'briefs that say none',
        paged([briefs()]),
        'block 1: a line of briefs does not say what it says when it holds none',
    ],
    [
        'an action of no call',
        document({ actions: [ask({ label: 'Go', weight: 'plain' })], says: 'It.' }),
        `an action names no call, has no label or ${weightRefusal}`,
    ],
    [
        'a weight of no list',
        document({
            actions: [off(opening('Go', 'machine/disk'), { weight: 'loud' })],
            says: 'It.',
        }),
        `an action opens no page, has no label or ${weightRefusal}`,
    ],
    [
        'an empty table silent',
        paged([table({ columns: ['Name'], title: 'Machines' })]),
        'block 1: a table has no column, or does not say what it says when it holds no row',
    ],
    [
        'a table of no column',
        paged([table({ none })]),
        'block 1: a table has no column, or does not say what it says when it holds no row',
    ],
    [
        'three next steps',
        document({
            actions: [
                opening('Disk', 'machine/disk'),
                opening('Memory', 'machine/memory'),
                opening('Network', 'machine/network'),
            ],
            says: 'It.',
        }),
        'the page offers 3 next steps: a page ends with two at most',
    ],
];

describe('page', () => {
    test.each(holders)('testAPageSaysWhenItHoldsNothing: %s', (_does, held, want) => {
        // Given - a page, briefs, a table or a tree

        // Then - it says it holds nothing exactly when it lists nothing
        expect(empty(held)).toBe(want);
    });

    test('testADocumentIsWrittenAsItIsRead', () => {
        // Given - a document with an action, a pick, and a notice, tiles, briefs and a table

        // Then - it is sound, and written key for key as the desktop app reads it
        expect(sound(written)).toBe('');
        expect(JSON.stringify(written)).toBe(wanted);
    });

    test.each(unsound)('testADocumentThatIsNotSoundIsRefused: %s', (_name, given, want) => {
        // Given - a document that is not sound

        // Then - it is refused before it is sent, in words
        expect(sound(given)).toBe(want);
    });

    test('testADocumentIsWrittenAsItIsRead: what is empty by meaning is left out', () => {
        // Given - a document, a card, an ask and a name given their empty actions, none, figures, opens and input
        const bare = document({ actions: [], none: '', says: 'It.' });
        const small = card({ figures: [], label: 'A', mark: 'a', opens: '' });

        // Then - each key Go leaves out when empty is left out
        expect(JSON.stringify([bare, small, asks({ input: '' }), named({ opens: '' })])).toBe(
            '[{"blocks":[],"says":"It."},{"label":"A","line":"","mark":"a","nested":false},{"kind":"none"},{"kind":"named","label":"","mark":"","nested":false}]',
        );
    });

    test('testATableWithNoTitleIsSound', () => {
        // Given - a table that goes untitled, its columns its only head
        const untitled = paged([
            table({ columns: ['Job'], none: 'No job.', rows: [[text({ text: 'backup-sync' })]] }),
        ]);

        // Then - it is sound
        expect(sound(untitled)).toBe('');
    });
});
