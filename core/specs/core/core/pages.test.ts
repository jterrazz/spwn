import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import type { Extension } from '../../../extension/extension.ts';
import { document, tiles } from '../../../extension/page.ts';
import type { Document } from '../../../extension/page.ts';
import { fleet } from '../__setup__/machines.ts';
import { devAndLab, told } from './__setup__/steps.ts';
import type { Step } from './__setup__/steps.ts';

const encoder = new TextEncoder();

// value: two greetings of the specimen kept on dev, as its job leaves them.
const history = JSON.stringify({
    documents: ['{"at":"1970-01-01T00:01:00Z"}', '{"at":"1970-01-01T00:02:00Z"}'],
    kind: 'history',
});
const kept = { document: encoder.encode(history), key: 'dev', store: 'example.greetings' };

// value: an entry of the tree for a machine that needs its owner once.
function entryOf(name: string): string {
    return `{"label":"${name}","mark":"machine","nested":false,"note":{"amount":{"unit":"count","value":1},"urgent":true},"page":"machine/${name}"}`;
}

function placeOf(name: string): string {
    return `{"back":{"label":"Machines","page":"machine/overview"},"entry":${entryOf(name)},"groups":[{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/${name}/overview"},{"label":"Machinefile","mark":"checklist","nested":false,"page":"machine/${name}/machinefile"},{"label":"Example","mark":"plug","nested":false,"page":"machine/${name}/example"}]}]}`;
}

const devRow =
    '[{"kind":"named","label":"dev","mark":"blue","nested":false,"opens":"machine/dev"},{"kind":"text","quiet":false,"text":""}]';

// value: what the tree and the pages of the specimen read, over dev running and lab stopped.
const paged: readonly Step[] = [
    [
        ['navigation', 'read'],
        0,
        `{"agent":[],"inbox":{"needs":[${entryOf('dev')},${entryOf('lab')}],"waits":[]},"machine":[{"entries":[${entryOf('dev')},${entryOf('lab')}],"title":"Machines"},{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/overview"},{"label":"Example","mark":"plug","nested":false,"page":"machine/example"}],"title":"Extensions"}],"os":[],"places":[${placeOf('dev')},${placeOf('lab')}],"waiting":{"inbox":2,"settings":0}}`,
        '',
    ],
    [
        ['pages', 'list'],
        0,
        '{"pages":[{"page":"machine/overview","title":"Overview"},{"page":"machine/example","title":"Example"},{"page":"machine/dev","title":"dev"},{"page":"machine/dev/overview","title":"Overview"},{"page":"machine/dev/machinefile","title":"Machinefile"},{"page":"machine/dev/example","title":"Example"},{"page":"machine/lab","title":"lab"},{"page":"machine/lab/overview","title":"Overview"},{"page":"machine/lab/machinefile","title":"Machinefile"},{"page":"machine/lab/example","title":"Example"}]}',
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
        '{"document":{"blocks":[{"kind":"notice","detail":"list what needs you again, and report the check if it stays unread","title":"this check could not be read: the machine could not be reached, so nothing was asked of it","tone":"warn"},{"kind":"briefs","briefs":[{"says":"never greeted","title":"Example"}],"none":"No page says anything of lab yet."}],"says":"lab · 1 thing needs you"},"kept":false,"state":"read"}',
        '',
    ],
    [
        ['pages', 'read', 'machine/dev/example'],
        0,
        '{"document":{"blocks":[{"kind":"notice","detail":"","title":"Welcome","tone":"plain"}],"says":"The word of welcome of a machine."},"kept":false,"state":"read"}',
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

const greetings = String.raw`{"rows":[{"store":"example.greetings","key":"dev","document":"{\"documents\":[\"{\\\"at\\\":\\\"1970-01-01T00:01:00Z\\\"}\",\"{\\\"at\\\":\\\"1970-01-01T00:02:00Z\\\"}\"],\"kind\":\"history\"}"}]}`;
const brief =
    '{"machine":"dev","lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}';

// value: each concept of the specimen asked of its owner, over dev running with two greetings kept and lab stopped.
const concepts: readonly Step[] = [
    [
        ['machines', 'show', 'dev'],
        0,
        '{"name":"dev","state":"running","pages":[{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"},{"id":"example","title":"Example","icon":"plug","order":7,"pattern":"table","call":"example.read"}]}',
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
        '{"machine":"dev","greeting":"hello","answer":"","word":"welcome"}',
        '',
    ],
    [
        ['overview', 'read', '--on', 'dev'],
        0,
        '{"machine":"dev","needs":[{"id":"2a3ebb5a","check":"welcomed","tone":"warn","says":"dev has no word of welcome","repair":"give it a `motd`","fixes":false,"unread":false}],"lines":[{"page":"example","title":"Example","says":"2 greetings kept, the last at 1970-01-01T00:02:00Z"}]}',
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

describe('pages', () => {
    afterEach(settled);

    test("testEveryConceptOfTheSpecimenReachesItsOwner: the specimen's tab, call, check, history and switch each reach the brick that owns it", async () => {
        // Given - the core over the machines with the specimen, two greetings kept on dev
        const on = await fleet(devAndLab, { extensions: [example()], planted: [kept] });

        // When - each step is told
        const said = await told(on, concepts);

        // Then - each answers as its owner does, and the double of tart answered every run
        expect([said, on.unanswered]).toStrictEqual([concepts, []]);
    });

    test('testAPageOfBlocksIsReadThroughItsCallAndTheTreeNamesIt: a page of blocks is read through the call its part declared, the tree names it once per machine, and a machine that does not answer is unread', async () => {
        // Given - the core over the machines with the specimen
        const on = await fleet(devAndLab, { extensions: [example()] });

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
