import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import type { World } from '../../../engine/engine/composition.ts';
import { defineConfiguration } from '../../../extension/bind.ts';
import type { Call } from '../../../extension/command.ts';
import { machineSpace } from '../../../extension/extension.ts';
import type { Extension } from '../../../extension/extension.ts';
import { document, listing, plugIcon, sunIcon } from '../../../extension/page.ts';
import type { Document, Page } from '../../../extension/page.ts';
import { from } from '../../../kernel/failure/mode.ts';
import { fleet, released } from '../__setup__/machines.ts';
import { devAndLab, told, welcoming } from './__setup__/steps.ts';

function sections(
    file: Readonly<Record<string, Readonly<Record<string, string>>>>,
): ReadonlyMap<string, ReadonlyMap<string, string>> {
    return new Map(
        Object.entries(file).map(([name, keys]) => [name, new Map(Object.entries(keys))]),
    );
}

// value: what composing the core over the machines answered: nothing, or the sentence it was refused in.
async function composed(
    world: Partial<World> | undefined,
    extensions: readonly Extension[] = [],
): Promise<string> {
    try {
        await fleet(devAndLab, { extensions, ...(world === undefined ? {} : { world }) });
        return '';
    } catch (error) {
        return from(error).message;
    }
}

const shown =
    '{"name":"dev","state":"running","pages":[{"id":"overview","title":"Overview","icon":"grid","order":1,"pattern":"dashboard","call":"overview.read"},{"id":"machinefile","title":"Machinefile","icon":"checklist","order":2,"pattern":"object","call":"machinefile.plan"}]}';

// value: the machines as the core lists them: the guests Spwn made, and no This Mac.
const listed: readonly [number, string, string] = [
    0,
    '{"machines":[{"name":"dev","state":"running"},{"name":"lab","state":"stopped"}]}',
    '',
];

const configured =
    '{"sections":[{"name":"example","summary":"How the specimen runs.","keys":[{"name":"word","kind":"text","value":"bonjour","variable":"","secret":false,"summary":"the word the specimen says beside the machine\'s own"},{"name":"token","kind":"text","value":"(set)","variable":"","secret":true,"summary":"a secret the specimen holds and never shows"}]}]}';

function firstOf<T>(list: readonly T[] | undefined): T {
    const [one] = list ?? [];
    if (one === undefined) {
        throw new Error('the specimen declares none of this');
    }
    return one;
}

function drawn(): Document {
    return document({ blocks: [], says: 'It.' });
}

// value: the specimen whose one page is laid as the proof says, its id, title and call the specimen's own.
function paged(page: Omit<Page, 'answers' | 'id' | 'title'>): readonly Extension[] {
    return [
        {
            ...example(),
            pages: [{ ...page, answers: 'example.read', id: 'example', title: 'Example' }],
        },
    ];
}

// value: the specimen's one page as it lays it, its body taken away.
function bare(): Omit<Page, 'answers' | 'id' | 'title'> {
    const { icon, order, pattern } = firstOf(example().pages);
    return { icon, order, pattern };
}

// value: the specimen's calls with no command of their own, each still answering for a machine.
function uncommanded(): readonly Call[] {
    return (example().calls ?? []).map(
        (call): Call =>
            (machine) =>
                call(machine),
    );
}

// value: what the core cannot hold, each refused at composition in the words of the oracle's own case
// (`__legacy__/go/core/specs/core_test.go:336`); a key planned in "dusk", and a page whose icon is "rocket" or none or
// whose pattern is "wall", are closed out by the types `Phase`, `Icon` and `Pattern` before anything is composed.
const cannotHold: readonly (readonly [string, readonly Extension[], string])[] = [
    [
        'a key whose extension did not declare the grant its steps need',
        [{ ...example(), grants: [] }],
        'extension.refused: example: the key example needs the grant run-on-machine: its steps run on the machine',
    ],
    [
        'a key two extensions give',
        [example(), { ...example(), calls: [], jobs: [], kinds: [], name: 'second', pages: [] }],
        'extension.refused: second: the key example is already given by example',
    ],
    [
        'a page two parts give, which `pages.read` would find by its id alone',
        [
            example(),
            {
                name: 'echo',
                outline: { pages: [{ icon: plugIcon, id: 'example', order: 8, title: 'Echo' }] },
                summary: 'It outlines a page another part gives.',
            },
        ],
        'extension.refused: echo: the page example is already given by example',
    ],
    [
        'a page one part gives twice',
        [{ ...example(), pages: [firstOf(example().pages), firstOf(example().pages)] }],
        'extension.refused: example: the page example is already given by example',
    ],
    [
        'a call named outside its extension',
        [{ ...example(), calls: uncommanded(), name: 'stranger' }],
        'extension.refused: stranger: the call example.read is not named stranger.<verb>',
    ],
    [
        'a command named outside its extension',
        [
            {
                ...example(),
                calls: [],
                commands: [firstOf(example().calls?.flatMap((call) => call.command ?? []))],
                name: 'outsider',
                pages: [],
            },
        ],
        'extension.refused: outsider: the command "example.read" is no call named outsider.<verb>: an extension commands its own noun alone',
    ],
    [
        'a page no call of its extension answers',
        [
            {
                name: 'shadow',
                pages: [
                    {
                        answers: '',
                        blocks: drawn,
                        icon: plugIcon,
                        id: 'shadow',
                        order: 1,
                        pattern: listing,
                        title: 'Shadow',
                    },
                ],
                summary: 'It shows a place nothing answers.',
            },
        ],
        'extension.refused: shadow: the page shadow is answered by "", which is no call of the extension',
    ],
    [
        'a page that is code and blocks together',
        paged({ ...bare(), blocks: drawn, code: 'example' }),
        'extension.refused: example: the page example is blocks and code together: its body has one author',
    ],
    [
        'a page that is neither',
        paged(bare()),
        'extension.refused: example: the page example is neither blocks nor code: nothing draws its body',
    ],
    [
        'a coded page whose code names no file',
        paged({ ...bare(), code: '../other' }),
        'extension.refused: example: the page example is drawn by the code "../other", which is no name of a file of `display/`',
    ],
    [
        'a page that says no place in the tree',
        paged({ ...bare(), blocks: drawn, order: 0 }),
        'extension.refused: example: the page example says no place in the tree: its order counts from 1',
    ],
    [
        'an outline whose page says no title',
        [
            {
                name: 'untitled',
                outline: { pages: [{ icon: plugIcon, id: 'untitled', order: 1, title: '' }] },
                summary: 'It outlines a page the tree cannot list.',
            },
        ],
        'extension.refused: untitled: the page untitled says no title: the tree lists a page by its title',
    ],
    [
        'two pages of one space at one place',
        [
            example(),
            {
                name: 'rival',
                outline: { pages: [{ icon: sunIcon, id: 'rival', order: 7, title: 'Rival' }] },
                space: machineSpace,
                summary: 'It outlines a page at the place of another.',
            },
        ],
        'extension.refused: rival: the page rival is placed at 7, as the page example of example: two pages of one space never tie',
    ],
    [
        'a history that keeps nothing',
        [
            {
                histories: [{ description: 'The notes it took.', keeps: 0, name: 'notes' }],
                name: 'hollow',
                summary: 'It remembers nothing.',
            },
        ],
        'extension.refused: hollow: the history "notes" has no name, or keeps nothing',
    ],
    [
        'a history that says nothing of what it keeps',
        [
            {
                histories: [{ description: '', keeps: 1, name: 'notes' }],
                name: 'mute',
                summary: 'It remembers.',
            },
        ],
        'extension.refused: mute: the history notes has no description of one line',
    ],
    [
        'a history described on two lines',
        [
            {
                histories: [{ description: 'The notes.\nAll of them.', keeps: 1, name: 'notes' }],
                name: 'verbose',
                summary: 'It remembers.',
            },
        ],
        'extension.refused: verbose: the history notes has no description of one line',
    ],
    [
        'a history whose book is a store the memory already keeps',
        [
            {
                histories: [{ description: 'The images it took.', keeps: 1, name: 'images' }],
                name: 'machine',
                summary: 'It remembers.',
            },
        ],
        'extension.refused: the history images of machine: the memory already keeps a store machine.images',
    ],
];

afterEach(settled);

describe('core', () => {
    afterEach(released);

    test('testAWrongConfigurationRefusesTheProgram: the configuration is read once and whole, a section or a key nothing declares refusing the program before any call runs', async () => {
        // Given - a section no unit declares, a key no section declares, and a section key named as a Machinefile key
        const engine = sections({ engine: { colour: 'red' } });
        const key = sections({ example: { colour: 'red' } });
        const clash: Extension = {
            ...example(),
            configuration: defineConfiguration({
                fields: {
                    example: { default: 'welcome', help: 'a word', json: 'example', kind: 'text' },
                },
                summary: 'How the specimen runs.',
            }),
        };

        // When - the core is composed over each
        const said = [
            await composed({ configuration: engine }),
            await composed({ configuration: key }, [example()]),
            await composed(undefined, [clash]),
        ];

        // Then - each is refused in a sentence that names the section or the key
        expect(said).toStrictEqual([
            'configuration.refused: the file has a section `engine`, which no unit of this build declares',
            'configuration.refused: the file sets `example.colour`, a key its section does not declare',
            'extension.refused: example: the configuration key example has the name of the key example given by example: how the program runs is not what a machine should be',
        ]);
    });

    test('testTheConfigurationCrossesThroughTheContractAndASecretNeverDoes: each unit is handed its own section, a value crosses to the machine through the contract, and a secret says it is set and is in no stream', async () => {
        // Given - the specimen's section setting its word and its secret
        const file = sections({ example: { token: 's3cret-value', word: 'bonjour' } });
        const on = await fleet(devAndLab, {
            extensions: [example()],
            guests: welcoming,
            world: { configuration: file },
        });

        // When - the configuration is shown, and the specimen reads dev
        const said = await told(on, [
            [['configuration', 'show'], 0, '', ''],
            [['example', 'read', '--on', 'dev'], 0, '', ''],
        ]);

        // Then - the word crosses, the secret is said set, and its value is in no stream
        const leaked = JSON.stringify(said).includes('s3cret-value');
        expect([said, leaked]).toStrictEqual([
            [
                [['configuration', 'show'], 0, configured, ''],
                [
                    ['example', 'read', '--on', 'dev'],
                    0,
                    '{"machine":"dev","greeting":"hello","answer":"welcome","word":"bonjour"}',
                    '',
                ],
            ],
            false,
        ]);
    });

    test('testTheCoreComposesWithNoExtension: the core alone is whole: it composes, shows its own tab of a machine, and reads nothing of a part', async () => {
        // Given - the core over the machines, with no extension
        const on = await fleet(devAndLab);

        // When - a machine is shown and its overview read and briefed
        const said = await told(on, [
            [['machines', 'show', 'dev'], 0, '', ''],
            [['overview', 'read', '--on', 'dev'], 0, '', ''],
            [['overview', 'brief', '--on', 'dev'], 0, '', ''],
        ]);

        // Then - the core's two pages, and an overview with nothing in it
        expect([said, on.unanswered]).toStrictEqual([
            [
                [['machines', 'show', 'dev'], 0, shown, ''],
                [
                    ['overview', 'read', '--on', 'dev'],
                    0,
                    '{"machine":"dev","needs":[],"lines":[]}',
                    '',
                ],
                [['overview', 'brief', '--on', 'dev'], 0, '{"machine":"dev","lines":[]}', ''],
            ],
            [],
        ]);
    });

    test('testThisMacIsListedWhereTheWorldSaysThisComputerIsOne: the machines listed are the guests Spwn made, whatever system the proof runs on, and This Mac is never one of them', async () => {
        // Given - the core over the machines
        const on = await fleet(devAndLab);

        // When - the machines are listed
        const said = await on.run('machines', 'list');

        // Then - dev and lab, and no This Mac
        expect(said).toStrictEqual(listed);
    });

    test('a quit that stops the machines stops each one of the engine that runs, through the fleet the core composed', async () => {
        // Given - the core over the machines, dev running and lab stopped, a guest powered off from inside when asked
        const on = await fleet(devAndLab, {
            guests: {
                answers: (_name, command) =>
                    command.join(' ').endsWith('systemctl --no-block poweroff')
                        ? { errors: '', exit: 0, output: '' }
                        : undefined,
            },
        });

        // When - the engine quits and stops the machines, then they are listed
        const said = await on.run('quit', '--stop-machines', '--yes');
        const after = await on.run('machines', 'list');

        // Then - dev was stopped, and lab was left as it was
        expect([said, after]).toStrictEqual([
            [0, '{"stopped":["dev"]}', ''],
            [
                0,
                '{"machines":[{"name":"dev","state":"stopped"},{"name":"lab","state":"stopped"}]}',
                '',
            ],
        ]);
    });

    test('testTheVariableNeverSaysWhetherThisComputerIsAMac: no configuration says whether this computer is a Mac: a section that tries is refused, and the list holds no This Mac', async () => {
        // Given - a file that sets whether this computer is a Mac under the machines
        const file = sections({ machines: { 'this-mac': 'true' } });

        // When - the core is composed over it, and the machines are listed with no file
        const refused = await composed({ configuration: file });
        const on = await fleet(devAndLab);
        const said = await on.run('machines', 'list');

        // Then - the file is refused, and the list invents no This Mac
        expect([refused, said]).toStrictEqual([
            'configuration.refused: the file has a section `machines`, which no unit of this build declares',
            listed,
        ]);
    });

    test("testWhatTheCoreCannotHoldIsRefusedAtComposition: a grant not declared, a name taken, a call, a command or a page outside its extension's name, a page or a history the core cannot draw or keep, each is refused when the core is composed", async () => {
        // Given - each part the core cannot hold, beside the specimen where its case needs one

        // When - the core is composed over each
        const said: string[] = [];
        for (const [, extensions] of cannotHold) {
            said.push(await composed(undefined, extensions));
        }

        // Then - each is refused at composition, naming what breaks
        expect(said).toStrictEqual(cannotHold.map((one) => one[2]));
    });

    test('testAReachThatIsNotGrantedIsRefused: a handler reaches a machine only as far as its grants, and the machine never hears of it', async () => {
        // Given - the specimen with neither its grant nor its key
        const reaching: Extension = { ...example(), grants: [], keys: [] };
        const on = await fleet(devAndLab, { extensions: [reaching], guests: welcoming });
        const before = on.asked.length;

        // When - it reads dev
        const [exit, , stderr] = await on.run('example', 'read', '--on', 'dev');

        // Then - the handle refuses it, and nothing was run on dev
        const refused = stderr.includes('extension.not-granted: example: run-on-machine');
        const ran = on.asked.slice(before).filter((args) => args[0] === 'exec');
        expect([exit, refused, ran]).toStrictEqual([1, true, []]);
    });
});
