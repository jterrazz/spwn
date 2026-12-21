import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { document, tiles } from '../../../extension/page.ts';
import type { Document } from '../../../extension/page.ts';
import { writes } from '../../../extension/vocabulary.ts';
import { Effect } from '../../../plugin/plugin.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab, told, welcoming } from '../__setup__/steps.ts';
import type { Step } from '../__setup__/steps.ts';

// value: an effect of the proofs, as a plugin of the store gives one, under a name the core has never heard of.
const mode = new Effect({
    name: 'example-mode',
    set: (value) => {
        if (value !== 'on') {
            throw new Error('it is `on`');
        }
        return [writes('say the word of welcome', ['motd'])];
    },
    summary: 'Whether the machine says its word of welcome.',
    undo: [writes('say it one last time', ['motd'])],
});

const encoder = new TextEncoder();

// value: two greetings of the specimen kept on dev, as its job leaves them, under dev's creation (plan amendment 206).
const history = JSON.stringify({
    documents: ['{"at":"1970-01-01T00:01:00Z"}', '{"at":"1970-01-01T00:02:00Z"}'],
    kind: 'history',
});
const kept = {
    document: encoder.encode(history),
    key: 'dev@20261130T000000Z',
    store: 'example.greetings',
};

// value: the entries of the tree for dev, welcomed, and for lab, stopped, which needs nothing of its owner while it is
// value: (plan amendment 140 (c)).
const dev = '{"label":"dev","mark":"blue","nested":true,"page":"machine/dev"}';
const lab = '{"label":"lab","mark":"purple","nested":true,"page":"machine/lab"}';

function placeOf(name: string, entry: string): string {
    return `{"back":{"label":"All machines","page":"machine/overview"},"entry":${entry},"groups":[{"entries":[{"label":"Home","mark":"grid","nested":false,"page":"machine/${name}"},{"label":"Machinefile","mark":"checklist","nested":false,"page":"machine/${name}/machinefile"},{"label":"Plugins","mark":"plug","nested":false,"page":"machine/${name}/plugins"}]},{"entries":[{"label":"Example","mark":"plug","nested":false,"page":"machine/${name}/example"}],"title":"Its extensions"}]}`;
}

const devRow =
    '[{"kind":"named","label":"dev","mark":"blue","nested":false,"opens":"machine/dev"},{"kind":"text","quiet":false,"text":"welcome"}]';

// value: what the tree and the pages of the specimen read, over dev running and welcomed and lab stopped.
const paged: readonly Step[] = [
    [
        ['navigation', 'read'],
        0,
        `{"agent":[],"inbox":{"needs":[],"waits":[]},"machine":[{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/overview"}]},{"entries":[${dev},${lab}],"title":"Machines"},{"entries":[{"label":"Example","mark":"plug","nested":false,"page":"machine/example"}],"title":"Extensions"}],"os":[],"places":[${placeOf('dev', dev)},${placeOf('lab', lab)}],"waiting":{"inbox":0,"settings":0}}`,
        '',
    ],
    [
        ['needs', 'list'],
        0,
        '{"needs":[],"counts":[{"machine":"dev","needs":0},{"machine":"lab","needs":0}]}',
        '',
    ],
    [
        ['pages', 'list'],
        0,
        '{"pages":[{"page":"machine/overview","title":"Overview"},{"page":"machine/example","title":"Example"},{"page":"machine/dev","title":"dev"},{"page":"machine/dev/overview","title":"Overview"},{"page":"machine/dev/machinefile","title":"Machinefile"},{"page":"machine/dev/plugins","title":"Plugins"},{"page":"machine/dev/example","title":"Example"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/overview","title":"Overview"},{"page":"machine/lab/machinefile","title":"Machinefile"},{"page":"machine/lab/plugins","title":"Plugins"},{"page":"machine/lab/example","title":"Example"}]}',
        '',
    ],
    [
        ['pages', 'read', 'machine/example'],
        0,
        `{"document":{"blocks":[{"kind":"table","columns":["Machine","Word"],"none":"No machine is listed.","rows":[${devRow},[{"kind":"named","label":"lab","mark":"blue","nested":false,"opens":"machine/lab"},{"kind":"text","quiet":true,"text":"the machine did not answer the specimen"}]],"title":"Welcome"}],"says":"The word of welcome of every machine."},"kept":false,"state":"read"}`,
        '',
    ],
    [
        ['pages', 'read', 'machine/example', '--scope', 'dev'],
        0,
        `{"document":{"blocks":[{"kind":"table","columns":["Machine","Word"],"none":"No machine is listed.","rows":[${devRow}],"title":"Welcome"}],"says":"The word of welcome of every machine."},"kept":false,"state":"read"}`,
        '',
    ],
    [
        ['pages', 'read', 'machine/lab/overview'],
        0,
        '{"document":{"blocks":[{"kind":"briefs","briefs":[{"says":"never greeted","title":"Example"}],"none":"No page says anything of lab yet."}],"says":"lab · not read while stopped"},"kept":false,"state":"read"}',
        '',
    ],
    [
        ['pages', 'read', 'machine/dev/example'],
        0,
        '{"document":{"blocks":[{"kind":"notice","detail":"welcome","title":"Welcome","tone":"plain"}],"says":"The word of welcome of a machine."},"kept":false,"state":"read"}',
        '',
    ],
    [
        ['pages', 'read', 'machine/lab/example'],
        0,
        '{"marked":"example.unanswered","why":"the machine did not answer the specimen","state":"unread"}',
        '',
    ],
    [['pages', 'read', 'machine/dev/moon'], 0, '{"state":"absent"}', ''],
];

const greetings = String.raw`{"rows":[{"store":"example.greetings","key":"dev@20261130T000000Z","document":"{\"documents\":[\"{\\\"at\\\":\\\"1970-01-01T00:01:00Z\\\"}\",\"{\\\"at\\\":\\\"1970-01-01T00:02:00Z\\\"}\"],\"kind\":\"history\"}"}]}`;
const brief =
    '{"verdict":{"differ":0,"says":"No Machinefile","unread":0},"machine":"dev","lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}';

// value: each concept of the specimen asked of its owner, over dev running with two greetings kept and lab stopped.
const concepts: readonly Step[] = [
    [
        ['machines', 'show', 'dev'],
        0,
        '{"id":"dev","name":"dev","state":"running","pages":[{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},{"id":"plugins","title":"Plugins","icon":"plug","order":3,"pattern":"table","call":"plugins.list"},{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}]}',
        '',
    ],
    [
        ['extensions', 'list'],
        0,
        '{"extensions":[{"name":"example","summary":"The smallest extension that gives one of everything.","status":"living","grants":["run-on-machine"],"kinds":["greeting"],"calls":["example.read"],"keys":["example"],"pages":[{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}],"checks":["welcomed"],"jobs":["greet"],"histories":["greetings"]}]}',
        '',
    ],
    [
        ['extensions', 'show', 'example'],
        0,
        '{"name":"example","summary":"The smallest extension that gives one of everything.","status":"living","grants":["run-on-machine"],"kinds":["greeting"],"calls":["example.read"],"keys":["example"],"pages":[{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}],"checks":["welcomed"],"jobs":["greet"],"histories":["greetings"]}',
        '',
    ],
    [['overview', 'brief', '--on', 'dev'], 0, brief, ''],
    [['memory', 'dump', '--store', 'example.greetings'], 0, greetings, ''],
    [
        ['extensions', 'off', 'example', '--machine', 'dev'],
        0,
        '{"extension":"example","machine":"dev","on":false}',
        '',
    ],
    [['memory', 'dump', '--store', 'example.greetings'], 0, greetings, ''],
    [
        ['extensions', 'on', 'example', '--machine', 'dev'],
        0,
        '{"extension":"example","machine":"dev","on":true}',
        '',
    ],
    [
        ['example', 'read', '--on', 'dev'],
        0,
        '{"machine":"dev","greeting":"hello","answer":"welcome","word":"welcome"}',
        '',
    ],
    [
        ['overview', 'read', '--on', 'dev'],
        0,
        '{"machine":"dev","needs":[],"verdict":{"differ":0,"says":"No Machinefile","unread":0},"lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}',
        '',
    ],
    [['settings', 'show', '--on', 'dev', 'example-mode'], 2, '', 'settings.not-set: example-mode'],
    [
        ['settings', 'set', '--on', 'dev', 'example-mode', 'on'],
        0,
        '{"machine":"dev","name":"example-mode","value":"on","effect":"say the word of welcome"}',
        '',
    ],
    [
        ['settings', 'show', '--on', 'dev', 'example-mode'],
        0,
        '{"machine":"dev","name":"example-mode","value":"on"}',
        '',
    ],
    [['example', 'read', '--on', 'ghost'], 2, '', 'extension.no-machine: ghost'],
    [
        ['example', 'read', '--on', 'lab'],
        1,
        '',
        'example.unanswered: lab: extension.machine-unreachable: lab: machine.not-running: lab',
    ],
];

function tilesOnly(): Document {
    return document({ blocks: [tiles()], says: 'It.' });
}

// value: the specimen whose page, laid out as a table, draws a row of tiles.
function astray(): Extension {
    const specimen = example();
    const pages = (specimen.pages ?? []).map((page) => ({ ...page, blocks: tilesOnly }));
    return { ...specimen, pages };
}

afterEach(settled);

describe('pages', () => {
    afterEach(released);

    test("testEveryConceptOfTheSpecimenReachesItsOwner: the specimen's tab, call, check, history and switch each reach the brick that owns it, and the effect of a plugin reaches the brick of settings", async () => {
        // Given - the core over the machines with the specimen and the effect, two greetings kept on dev
        const on = await fleet(devAndLab, {
            extensions: [example()],
            guests: welcoming,
            planted: [kept],
            world: { effects: [mode] },
        });

        // When - each step is told
        const said = await told(on, concepts);

        // Then - each answers as its owner does, and the double of tart answered every run
        expect([said, on.unanswered]).toStrictEqual([concepts, []]);
    });

    test('testAPageOfBlocksIsReadThroughItsCallAndTheTreeNamesIt: a page of blocks is read through the call its part declared, the tree names it once per machine, and a machine that does not answer is unread', async () => {
        // Given - the core over the machines with the specimen, dev saying its word of welcome
        const on = await fleet(devAndLab, { extensions: [example()], guests: welcoming });

        // When - the tree and each page is read
        const said = await told(on, paged);

        // Then - each reads as the tree and its pages say
        expect(said).toStrictEqual(paged);
    });

    test('testAPageItsPatternDoesNotHoldReachesNoFace: a document its pattern does not hold fails the read by its declared code, and answers nothing', async () => {
        // Given - the specimen whose page laid out as a table draws a row of tiles
        const on = await fleet(devAndLab, { extensions: [astray()] });

        // When - its page of dev is read
        const [exit, stdout, stderr] = await on.run('pages', 'read', 'machine/dev/example');

        // Then - the read fails as unsound, and no state is answered
        const unsound = `${stdout}${stderr}`.includes('navigation.unsound');
        expect([exit, unsound, stdout.includes('"state"')]).toStrictEqual([1, true, false]);
    });
});
