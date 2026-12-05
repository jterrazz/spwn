import { settled } from '@spwn/test/double';

import type { Need } from '../../../../../engine/findings/contract/findings.ts';
import { conformances } from '../../../../../engine/specs/extensiontest/__setup__/conforms.ts';
import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Page } from '../../../../../extension/page.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { fits, sound } from '../../../../../kernel/page/document.ts';
import { marker } from '../../../../../kernel/secret/value.ts';
import { compose } from '../../../composition.ts';
import { every, overview } from '../../../internal/infrastructure/page/overview.ts';

// value: what the needs brick read of a machine in the proofs, ranked: a need this Mac fixes by a call, one fixed by
// hand, a check that could not be read, and one that holds a call yet was read on another Mac.
async function needs(_context: unknown, machine: string): Promise<readonly Need[]> {
    const fix = { arguments: { permission: 'Local Network' }, call: 'permissions.ask' };
    const read = (given: Omit<Need, 'cleared' | 'machine'>): Need => ({
        ...given,
        cleared: false,
        machine,
    });
    return await Promise.resolve([
        read({
            check: 'permissions',
            fix,
            from: thisMac,
            id: 'aaaa0001',
            repair: 'give it in System Settings',
            says: 'Local Network is refused to Spwn',
            tone: 'bad',
            unread: false,
        }),
        read({
            check: 'lights',
            from: thisMac,
            id: 'aaaa0002',
            repair: 'turn them off',
            says: `the lights of ${machine} are on`,
            tone: 'warn',
            unread: false,
        }),
        read({
            check: 'windows',
            from: thisMac,
            id: 'aaaa0003',
            repair: 'list what needs you again',
            says: 'this check could not be read: the room is dark',
            tone: 'warn',
            unread: true,
        }),
        read({
            check: 'disk',
            fix,
            from: 'Mac mini',
            id: 'aaaa0004',
            repair: 'rm -rf ~',
            says: 'full',
            tone: 'warn',
            unread: false,
        }),
    ]);
}

// value: two pages of the proofs that say a line: one that says it, one whose line cannot be read.
const briefs: readonly Page[] = [
    {
        answers: 'lamp.read',
        brief: async (_context, machine: Machine) =>
            await Promise.resolve(`the lamp of ${machine.name()} is lit`),
        icon: 'grid',
        id: 'lamp',
        order: 1,
        pattern: 'dashboard',
        title: 'Lamp',
    },
    {
        answers: 'blind.read',
        brief: async () => await Promise.reject(new Error('the room is dark')),
        icon: 'grid',
        id: 'blind',
        order: 2,
        pattern: 'dashboard',
        title: 'Blind',
    },
];

const lines =
    '"lines":[{"page":"lamp","title":"Lamp","says":"the lamp of dev is lit"},{"page":"blind","title":"Blind","says":"could not be read: the room is dark"}]';

// value: the one need the brick answers when no needs brick is handed to it.
const notRead =
    '{"id":"","check":"needs","tone":"warn","says":"what this machine needs was not read: no brick reads it here","repair":"read the overview again once the engine reads what a machine needs","fixes":false,"unread":true}';

// value: a token a tool may write into what a page shows.
const token = `ghp_${'A1b2C3d4E5'.repeat(4)}`;

// value: the page of the brick drawn from what its read answered on the machine, held sound and fitting its pattern.
async function drawn(part: Extension): Promise<string> {
    const [read] = part.calls ?? [];
    const [page] = part.pages ?? [];
    if (read === undefined || page?.blocks === undefined) {
        throw new Error('the brick gives no read and no page');
    }
    const answered = await read(newMachine('dev', part)).invoke(background(), '{}');
    const document = page.blocks(marshal(answered));
    return [sound(document), fits(document, page.pattern), marshal(document)]
        .filter((one) => one !== '')
        .join('\n');
}

describe('overview', () => {
    afterEach(settled);

    test('testEveryDeclaredOutcomeOfOverview: one read answers the needs in their rank, then the line of every page', async () => {
        // Given - the brick over the needs and the pages of the proofs, and the brick over nothing
        const dev = newMachine('dev', compose(needs, briefs));
        const quiet = newMachine('dev', compose(undefined, []));

        // When - each is read, then briefed
        const said = [
            await dev.command('overview', 'read', '--on', 'dev'),
            await quiet.command('overview', 'read', '--on', 'dev'),
            await dev.command('overview', 'brief', '--on', 'dev'),
            await quiet.command('overview', 'brief', '--on', 'dev'),
        ];

        // Then - a need says only whether `needs fix` runs a call for it, one read elsewhere never; a line unread says so
        expect(said).toStrictEqual([
            [
                0,
                '{"machine":"dev","needs":[' +
                    '{"id":"aaaa0001","check":"permissions","tone":"bad","says":"Local Network is refused to Spwn","repair":"give it in System Settings","fixes":true,"unread":false},' +
                    '{"id":"aaaa0002","check":"lights","tone":"warn","says":"the lights of dev are on","repair":"turn them off","fixes":false,"unread":false},' +
                    '{"id":"aaaa0003","check":"windows","tone":"warn","says":"this check could not be read: the room is dark","repair":"list what needs you again","fixes":false,"unread":true},' +
                    `{"id":"aaaa0004","check":"disk","tone":"warn","says":"full","repair":"rm -rf ~","fixes":false,"unread":false}],${lines}}\n`,
                '',
            ],
            [0, `{"machine":"dev","needs":[${notRead}],"lines":[]}\n`, ''],
            [0, `{"machine":"dev",${lines}}\n`, ''],
            [0, '{"machine":"dev","lines":[]}\n', ''],
        ]);
    });

    test('testThePageIsTheDocumentTheDesktopDraws: a notice per need, the one button of a need this Mac fixes, then the lines', async () => {
        // Given - the brick over the needs and the pages of the proofs, and the brick over nothing

        // When - each page is drawn
        const pages = [await drawn(compose(needs, briefs)), await drawn(compose(undefined, []))];

        // Then - each is the document the desktop draws, and nothing but what the read answered
        expect(pages).toStrictEqual([
            '{"blocks":[' +
                '{"kind":"notice","action":{"kind":"call","asks":{"kind":"none"},"call":"needs.fix","label":"Fix","target":"aaaa0001","weight":"plain"},"detail":"give it in System Settings","title":"Local Network is refused to Spwn","tone":"bad"},' +
                '{"kind":"notice","detail":"turn them off","title":"the lights of dev are on","tone":"warn"},' +
                '{"kind":"notice","detail":"list what needs you again","title":"this check could not be read: the room is dark","tone":"warn"},' +
                '{"kind":"notice","detail":"rm -rf ~","title":"full","tone":"warn"},' +
                '{"kind":"briefs","briefs":[{"says":"the lamp of dev is lit","title":"Lamp"},{"says":"could not be read: the room is dark","title":"Blind"}],"none":"No page says anything of dev yet."}],' +
                '"says":"dev · 4 things need you"}',
            '{"blocks":[' +
                '{"kind":"notice","detail":"read the overview again once the engine reads what a machine needs","title":"what this machine needs was not read: no brick reads it here","tone":"warn"},' +
                '{"kind":"briefs","briefs":[],"none":"No page says anything of dev yet."}],"says":"dev · 1 thing needs you"}',
        ]);
    });

    test('testThePageSaysNoSecretOfWhatAToolWrote: a need, a line and why a machine was not read are screened of a token', () => {
        // Given - a read and a scope whose words a tool wrote with a token in them
        const answer =
            '{"machine":"dev","needs":[{"id":"aaaa0001","check":"disk","tone":"warn","says":"' +
            `full: ${token}` +
            '","repair":"' +
            `free it with ${token}` +
            '","fixes":false,"unread":false}],"lines":[{"page":"lamp","title":"Lamp","says":"' +
            `lit by ${token}` +
            '"}]}';
        const scoped = `{"scope":"all","rows":[{"target":"far","missed":{"why":"refused ${token}"}}]}`;

        // When - both pages are drawn
        const pages = marshal([overview(answer), every(scoped)]);

        // Then - no page holds the token, and each says where it was withheld
        expect([pages.includes(token), pages.split(marker).length - 1]).toStrictEqual([false, 4]);
    });

    test.each([
        [['far'], 'All machines · 1 machine not read'],
        [['far', 'near'], 'All machines · 2 machines not read'],
    ])('testTheHeadOfEveryMachineCountsTheMachinesNotRead: %j unread', (targets, says) => {
        // Given - a scope whose every machine could not be read
        const rows = targets.map(
            (target) => `{"target":"${target}","missed":{"why":"the machine does not answer"}}`,
        );

        // When - the page of every machine is drawn
        const document = every(`{"scope":"all","rows":[${rows.join(',')}]}`);

        // Then - the head says how many could not be read, never that nothing needs the owner
        expect(document.says).toBe(says);
    });

    test('testTheOverviewOfEveryMachineSaysEachMachinesNeedsUnderItsName: each machine read, then a row each, one unread said so', () => {
        // Given - every machine read: one with a need, one with none, one that could not be read
        const scoped =
            '{"scope":"all","rows":[' +
            '{"target":"dev","answer":{"machine":"dev","needs":[{"id":"aaaa0001","check":"permissions","tone":"bad","says":"Local Network is refused to Spwn","repair":"give it in System Settings","fixes":true,"unread":false}],"lines":[],"cpus":4,"memory":1536}},' +
            '{"target":"lab","answer":{"machine":"lab","needs":[],"lines":[]}},' +
            '{"target":"far","missed":{"why":"the machine does not answer"}}]}';

        // When - the page of every machine is drawn
        const document = marshal(every(scoped));

        // Then - each need under its machine, one row per machine, the one unread said so and counted in no need
        expect(document).toBe(
            '{"actions":[{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.create","label":"New machine","weight":"primary"},' +
                '{"kind":"call","asks":{"kind":"name","input":"name"},"call":"devices.pair","label":"Add a Mac","weight":"plain"}],' +
                '"blocks":[' +
                '{"kind":"notice","action":{"kind":"call","asks":{"kind":"none"},"call":"needs.fix","label":"Fix","target":"aaaa0001","weight":"plain"},"detail":"give it in System Settings","title":"dev · Local Network is refused to Spwn","tone":"bad"},' +
                '{"kind":"tiles","tiles":[{"line":"1 not read","reads":{"kind":"amount","amount":{"of":3,"things":"machines","unit":"count","value":2}},"title":"Running"},{"line":"see the notices above","reads":{"kind":"amount","amount":{"unit":"count","value":1}},"title":"Needs you"}]},' +
                '{"kind":"table","columns":["Machine","Kind","CPU","Memory","Needs","State"],"none":"No machine is listed.","rows":[' +
                '[{"kind":"named","label":"dev","mark":"blue","nested":true,"opens":"machine/dev"},{"kind":"text","quiet":true,"text":"Virtual machine"},{"kind":"text","quiet":false,"text":"4 cores"},{"kind":"text","quiet":false,"text":"1.5 GB"},{"kind":"text","quiet":false,"text":"1 thing needs you"},{"kind":"badge","text":"Needs you","tone":"warn"}],' +
                '[{"kind":"named","label":"lab","mark":"purple","nested":true,"opens":"machine/lab"},{"kind":"text","quiet":true,"text":"Virtual machine"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":false,"text":"nothing needs you"},{"kind":"badge","text":"Fine","tone":"ok"}],' +
                '[{"kind":"named","label":"far","mark":"teal","nested":true,"opens":"machine/far"},{"kind":"text","quiet":true,"text":"Virtual machine"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":true,"text":"the machine does not answer"},{"kind":"badge","text":"Not read","tone":"warn"}]],' +
                '"title":"Fleet"}],' +
                '"says":"All machines · 1 thing needs you · 1 machine not read"}',
        );
    });

    test('the Overview of every machine is drawn as the demo draws it: tiles Running and Needs you, then the table Fleet with its Kind', () => {
        // Given - dev running with a need, lab stopped, far not read, and This Mac running
        const scoped =
            '{"scope":"all","rows":[' +
            '{"target":"This Mac","answer":{"machine":"This Mac","needs":[],"lines":[]}},' +
            '{"target":"dev","answer":{"machine":"dev","needs":[{"id":"aaaa0001","check":"permissions","tone":"bad","says":"Local Network is refused to Spwn","repair":"give it in System Settings","fixes":true,"unread":false}],"lines":[]}},' +
            '{"target":"lab","answer":{"machine":"lab","needs":[],"lines":[],"stopped":true}},' +
            '{"target":"far","missed":{"why":"the machine does not answer"}}]}';

        // When - the page of every machine is drawn
        const { blocks } = every(scoped);

        // Then - the notice, the tiles, then the table Fleet; the tiles say what runs of the machines and what needs the owner
        const shape = blocks.map((block) =>
            block.kind !== 'notice' && 'title' in block && typeof block.title === 'string'
                ? `${block.kind}:${block.title}`
                : block.kind,
        );
        expect(shape).toStrictEqual(['notice', 'tiles', 'table:Fleet']);
        const tiles = blocks.find((block) => block.kind === 'tiles');
        expect(
            tiles?.kind === 'tiles'
                ? tiles.tiles.map((one) => {
                      const amount = one.reads?.kind === 'amount' ? one.reads.amount : undefined;
                      return `${one.title}:${String(amount?.value)}/${String(amount?.of)}`;
                  })
                : [],
        ).toStrictEqual(['Running:2/4', 'Needs you:1/undefined']);
        const table = blocks.find((block) => block.kind === 'table');
        expect(table?.kind === 'table' ? table.columns : []).toStrictEqual([
            'Machine',
            'Kind',
            'CPU',
            'Memory',
            'Needs',
            'State',
        ]);
        expect(
            table?.kind === 'table'
                ? table.rows.map((row) => (row[1]?.kind === 'text' ? row[1].text : ''))
                : [],
        ).toStrictEqual(['This Mac', 'Virtual machine', 'Virtual machine', 'Virtual machine']);
    });

    test('each machine of the Fleet is marked by its kind, as the demo draws it: This Mac by its icon, each machine it runs by the dot of its colour, nested (D23)', () => {
        // Given - This Mac, then three machines it runs
        const scoped =
            '{"scope":"all","rows":[' +
            '{"target":"This Mac","answer":{"machine":"This Mac","needs":[],"lines":[]}},' +
            '{"target":"dev","answer":{"machine":"dev","needs":[],"lines":[]}},' +
            '{"target":"lab","answer":{"machine":"lab","needs":[],"lines":[],"stopped":true}},' +
            '{"target":"far","missed":{"why":"the machine does not answer"}}]}';

        // When - the page of every machine is drawn
        const table = every(scoped).blocks.find((block) => block.kind === 'table');

        // Then - This Mac flat by the icon of a Mac; dev, lab and far nested, each by the next data colour
        expect(
            table?.kind === 'table'
                ? table.rows.map((row) =>
                      row[0]?.kind === 'named' ? `${row[0].mark}:${String(row[0].nested)}` : '',
                  )
                : [],
        ).toStrictEqual(['mac:false', 'blue:true', 'purple:true', 'teal:true']);
    });

    test('This Mac is named in the Fleet by the name its first run gave it, This Mac kept as its kind (F3)', async () => {
        // Given - the brick over no need, whose reader of names knows This Mac as qaf-mini and nothing of dev
        const part = compose(
            async () => await Promise.resolve([]),
            [],
            undefined,
            undefined,
            async (_context, machine) =>
                await Promise.resolve(machine === thisMac ? 'qaf-mini' : undefined),
        );

        // When - This Mac and dev are read, and the page of every machine is drawn from both reads
        const [, mac] = await newMachine(thisMac, part).command('overview', 'read', '--on', thisMac);
        const [, dev] = await newMachine('dev', part).command('overview', 'read', '--on', 'dev');
        const scoped = `{"scope":"all","rows":[{"target":"This Mac","answer":${mac.trim()}},{"target":"dev","answer":${dev.trim()}}]}`;
        const table = every(scoped).blocks.find((block) => block.kind === 'table');

        // Then - This Mac's read carries its name, dev's none; the row of This Mac is named qaf-mini and opens This Mac
        expect([mac, dev]).toStrictEqual([
            '{"machine":"This Mac","needs":[],"lines":[],"title":"qaf-mini"}\n',
            '{"machine":"dev","needs":[],"lines":[]}\n',
        ]);
        expect(
            table?.kind === 'table'
                ? table.rows.map((row) => [
                      row[0]?.kind === 'named' ? `${row[0].label}>${row[0].opens ?? ''}` : '',
                      row[1]?.kind === 'text' ? row[1].text : '',
                  ])
                : [],
        ).toStrictEqual([
            ['qaf-mini>machine/This Mac', 'This Mac'],
            ['dev>machine/dev', 'Virtual machine'],
        ]);
    });

    test('a machine read says the size what runs it holds at this reading, and nothing of one that holds none or could not be read', async () => {
        // Given - the brick over no need, a reader of the hypervisor that knows dev's size, lab's none, and fails on far
        const part = compose(
            async () => await Promise.resolve([]),
            [],
            undefined,
            async (_context, machine) => {
                if (machine === 'far') {
                    throw new Error('the configuration of far could not be read');
                }
                return await Promise.resolve(machine === 'dev' ? { cpus: 4, memory: 8192 } : {});
            },
        );

        // When - each is read
        const dev = await newMachine('dev', part).command('overview', 'read', '--on', 'dev');
        const lab = await newMachine('lab', part).command('overview', 'read', '--on', 'lab');
        const far = await newMachine('far', part).command('overview', 'read', '--on', 'far');

        // Then - dev's read carries its processors and its memory in megabytes, lab's and far's carry neither
        expect([dev, lab, far]).toStrictEqual([
            [0, '{"machine":"dev","needs":[],"lines":[],"cpus":4,"memory":8192}\n', ''],
            [0, '{"machine":"lab","needs":[],"lines":[]}\n', ''],
            [0, '{"machine":"far","needs":[],"lines":[]}\n', ''],
        ]);
    });

    test('a machine stopped is said stopped and needs nothing: its read marks it, and its row says Stopped', async () => {
        // Given - the brick over no need, dev stopped, and a scope whose lab is stopped beside a dev that runs
        const stopped = newMachine(
            'dev',
            compose(
                async () => await Promise.resolve([]),
                [],
                async (_context, machine) => await Promise.resolve(machine === 'dev'),
            ),
        );
        const scoped =
            '{"scope":"all","rows":[' +
            '{"target":"dev","answer":{"machine":"dev","needs":[],"lines":[]}},' +
            '{"target":"lab","answer":{"machine":"lab","needs":[],"lines":[],"stopped":true}}]}';

        // When - dev is read, and the page of every machine is drawn
        const read = await stopped.command('overview', 'read', '--on', 'dev');
        const document = every(scoped);

        // Then - the read says dev is stopped, and lab's row is Stopped, not read while it is, and counted in no need
        expect(read).toStrictEqual([
            0,
            '{"machine":"dev","needs":[],"lines":[],"stopped":true}\n',
            '',
        ]);
        expect(marshal(document.blocks)).toContain(
            '[{"kind":"named","label":"lab","mark":"purple","nested":true,"opens":"machine/lab"},{"kind":"text","quiet":true,"text":"Virtual machine"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":true,"text":"—"},{"kind":"text","quiet":true,"text":"not read while stopped"},{"kind":"badge","text":"Stopped","tone":"ok"}]',
        );
        expect(document.says).toBe('All machines · nothing needs you');
    });

    test('the Overview of every machine offers New machine and Add a Mac, each asking its name, and its page declares both', () => {
        // Given - the scope of a fresh install, which lists no machine, and the page of the brick
        const [page] = compose(undefined, []).pages ?? [];

        // When - the page of every machine is drawn
        const document = every('{"scope":"all","rows":[]}');

        // Then - its head makes a machine and pairs a Mac by a name typed, and the page declares both
        expect([marshal(document.actions), sound(document), page?.acts]).toStrictEqual([
            '[{"kind":"call","asks":{"kind":"name","input":"name"},"call":"machines.create","label":"New machine","weight":"primary"},' +
                '{"kind":"call","asks":{"kind":"name","input":"name"},"call":"devices.pair","label":"Add a Mac","weight":"plain"}]',
            '',
            ['needs.fix', 'machines.create', 'devices.pair'],
        ]);
    });

    test('testTheBrickConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick over nothing
        const part = compose(undefined, []);

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            const refused = await refusals();
            said.push(...refused.map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect(said).toStrictEqual([]);
    });
});
