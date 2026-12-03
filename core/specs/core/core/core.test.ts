import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import type { World } from '../../../engine/engine/composition.ts';
import type { Extension } from '../../../extension/extension.ts';
import { from } from '../../../kernel/failure/mode.ts';
import { fleet } from '../__setup__/machines.ts';
import { devAndLab, told } from './__setup__/steps.ts';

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

describe('core', () => {
    afterEach(settled);

    test('testAWrongConfigurationRefusesTheProgram: the configuration is read once and whole, a section or a key nothing declares refusing the program before any call runs', async () => {
        // Given - a file with a section no unit declares, and one with a key the specimen's section does not declare
        const engine = sections({ engine: { colour: 'red' } });
        const key = sections({ example: { colour: 'red' } });

        // When - the core is composed over each
        const said = [
            await composed({ configuration: engine }),
            await composed({ configuration: key }, [example()]),
        ];

        // Then - each is refused in a sentence that names the section or the key
        expect(said).toStrictEqual([
            'configuration.refused: the file has a section `engine`, which no unit of this build declares',
            'configuration.refused: the file sets `example.colour`, a key its section does not declare',
        ]);
    });

    test('testTheConfigurationCrossesThroughTheContractAndASecretNeverDoes: each unit is handed its own section, a value crosses to the machine through the contract, and a secret says it is set and is in no stream', async () => {
        // Given - the specimen's section setting its word and its secret
        const file = sections({ example: { token: 's3cret-value', word: 'bonjour' } });
        const on = await fleet(devAndLab, {
            extensions: [example()],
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
                    '{"machine":"dev","greeting":"hello","answer":"","word":"bonjour"}',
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

    test('testWhatTheCoreCannotHoldIsRefusedAtComposition: a grant not declared, or a key two parts give, is refused when the core is composed', async () => {
        // Given - the specimen without its grant, and the specimen beside a second part that gives its key again
        const ungranted: Extension = { ...example(), grants: [] };
        const twice: Extension = {
            ...example(),
            calls: [],
            jobs: [],
            kinds: [],
            name: 'second',
            pages: [],
        };

        // When - the core is composed over each
        const said = [
            await composed(undefined, [ungranted]),
            await composed(undefined, [example(), twice]),
        ];

        // Then - each is refused at composition, naming what breaks
        expect(said).toStrictEqual([
            'extension.refused: example: the key example needs the grant run-on-machine: its steps run on the machine',
            'extension.refused: second: the key example is already given by example',
        ]);
    });

    test('testAReachThatIsNotGrantedIsRefused: a handler reaches a machine only as far as its grants, and the machine never hears of it', async () => {
        // Given - the specimen with neither its grant nor its key
        const reaching: Extension = { ...example(), grants: [], keys: [] };
        const on = await fleet(devAndLab, { extensions: [reaching] });

        // When - it reads dev
        const [exit, , stderr] = await on.run('example', 'read', '--on', 'dev');

        // Then - the handle refuses it
        const refused = stderr.includes('extension.not-granted: example: run-on-machine');
        expect([exit, refused]).toStrictEqual([1, true]);
    });
});
