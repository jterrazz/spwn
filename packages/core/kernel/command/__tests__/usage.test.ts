import { bind } from '../../call/call.ts';
import { marshal } from '../../call/json.ts';
import { given } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { failed } from '../../failure/failure.ts';
import { Mode } from '../../failure/mode.ts';
import { wire } from '../../schema/schema.ts';
import { Program } from '../command.ts';
import { help } from '../usage.ts';
import { drink, greet, greeting, machined, nobody, refresh, status } from './support/specimens.ts';
import type { Greeting } from './support/specimens.ts';
import { demo, failure, tell, unread, wanted } from './support/told.ts';
import type { Case } from './support/told.ts';

const refreshUsage =
    'command.bad-usage: demo specimen refresh [<name>] [--on <machine>] [--confirm <name> | <machine>] [--json]';
const refreshing = ['specimen', 'refresh'];

const refreshed: readonly Case[] = [
    [
        'one named, its name typed',
        [...refreshing, 'letter', '--on', 'dev', '--confirm', 'letter'],
        0,
        '{"name":"letter"}\n',
        '',
    ],
    [
        'one named, the machine typed',
        [...refreshing, 'letter', '--on', 'dev', '--confirm', 'dev'],
        2,
        '',
        'confirmation.mismatch: dev',
    ],
    [
        'one named, no word',
        [...refreshing, 'letter', '--on', 'dev'],
        2,
        '',
        'confirmation.name-needed: letter is refreshed',
    ],
    [
        'none named, the machine typed',
        [...refreshing, '--on', 'dev', '--confirm', 'dev'],
        0,
        '{"name":""}\n',
        '',
    ],
    [
        'none named, a name typed',
        [...refreshing, '--on', 'dev', '--confirm', 'letter'],
        2,
        '',
        'confirmation.mismatch: letter',
    ],
    [
        'none named, no word',
        [...refreshing, '--on', 'dev'],
        2,
        '',
        'confirmation.name-needed: everything is refreshed',
    ],
    [
        'none named, a yes',
        [...refreshing, '--on', 'dev', '--yes'],
        2,
        '',
        unread(refreshUsage, '--yes'),
    ],
    [
        'on This Mac, none named, a name typed',
        [...refreshing, '--confirm', 'macbook'],
        2,
        '',
        'confirmation.name-needed: everything is refreshed',
    ],
];

const optional = { name: { how: 'argument-optional' } } as const;

// value: whether a declaration confirmed by a name it may leave out is refused when the program is composed.
function refusedLeftOut(): boolean {
    const declaration = {
        answers: wire.any(),
        confirm: (): { consequence: string } => ({ consequence: 'it' }),
        errors: [],
        example: 'specimen it',
        inputs: optional,
        mark: 'confirm',
        name: 'specimen.it',
        names: 'name',
        summary: 'It.',
    } as const;
    try {
        bind(declaration, async (_context, input) => await Promise.resolve(input));
        return false;
    } catch {
        return true;
    }
}

const unreached = new Mode({
    code: 'extension.unreached',
    repair: 'open the machine, then ask again',
    type: failed,
    when: 'the machine the extension runs on did not answer',
});

const reach = bind(
    {
        answers: greeting,
        errors: [unreached, nobody],
        example: 'specimen reach',
        inputs: {},
        mark: 'reads',
        name: 'specimen.reach',
        summary: 'Reach the well.',
    },
    async (): Promise<Greeting> => await Promise.resolve({ text: 'reached', heard: null }),
);

// value: the one verb its noun shows.
const draw = bind(
    {
        answers: greeting,
        errors: [],
        example: 'well draw',
        inputs: {},
        mark: 'reads',
        name: 'well.draw',
        summary: 'Draw from the well.',
    },
    async (): Promise<Greeting> => await Promise.resolve({ text: 'drawn', heard: null }),
);

// value: a program of a call of the engine, a call one word of the exceptions names, a call typed by its noun and its
// verb, a noun of one verb, and a hidden call.
function typing(): Program {
    return new Program({
        calls: [greet, drink, status, reach, draw],
        excepted: { hello: 'specimen.greet' },
        hidden: new Set(['specimen.drink']),
        name: 'demo',
    });
}

const list =
    'demo <brick> <verb> <inputs> [--json] [--help]\n\n' +
    '  hello: Greet someone.\n' +
    '  status: Say the state.\n' +
    '  specimen reach: Reach the well.\n' +
    '  well draw: Draw from the well.\n';

const statusHelp = 'demo status [--json]\n\nSay the state.\n\nExample\n  demo status\n';

const helloHelp = `demo hello <name> [--voice <voice>] [--json]

Greet someone.

Inputs
  <name>: who is greeted
  --voice: how it is said

Example
  demo hello ada --voice loud

Errors
  specimen.nobody (refused, exit 2): the name is empty
    repair: name someone
`;

const reachHelp = `demo specimen reach [--json]

Reach the well.

Example
  demo specimen reach

Errors
  specimen.nobody (refused, exit 2): the name is empty
    repair: name someone
`;

const nounList =
    'demo specimen <verb> <inputs> [--json] [--help]\n\n' +
    '  hello: Greet someone.\n' +
    '  specimen reach: Reach the well.\n';

const helping: readonly Case[] = [
    ['the list, hidden calls left out, each as it is typed', [], 0, list, ''],
    ['the word help alone is the list', ['help'], 0, list, ''],
    ['help before a command is its help', ['help', 'status'], 0, statusHelp, ''],
    ['a call of the engine is typed by its verb alone', ['status', '--help'], 0, statusHelp, ''],
    ['a call the exceptions name is typed by that word', ['hello', '--help'], 0, helloHelp, ''],
    ['a noun asked its help lists every verb it shows', ['specimen', '--help'], 0, nounList, ''],
    [
        'a noun of one verb asked its help lists that verb',
        ['well', '--help'],
        0,
        'demo well <verb> <inputs> [--json] [--help]\n\n  well draw: Draw from the well.\n',
        '',
    ],
    [
        'the errors of the shared reach are left out',
        ['specimen', 'reach', '--help'],
        0,
        reachHelp,
        '',
    ],
    [
        'a hidden call still answers',
        ['specimen', 'drink', 'ada'],
        1,
        '',
        'specimen.deep: ada: asked twice: specimen.nobody: rain',
    ],
    [
        'a usage refused is typed as the help types it',
        ['status', 'now'],
        2,
        '',
        'command.bad-usage: demo status [--json]',
    ],
    [
        'a usage refused of an excepted call is typed by its word',
        ['hello'],
        2,
        '',
        'command.bad-usage: missing <name>. Usage: demo hello <name> [--voice <voice>] [--json]',
    ],
    ['help of no command is refused', ['help', 'nowhere'], 2, '', 'command.unknown: nowhere'],
];

// invariant: the help speaks as a person types: the list leaves the hidden calls out and names each call as it is
// typed, `help` asks the list or the help of what follows, a noun asked its help lists its verbs, one or many, a
// heading with nothing under it is left out, and the errors of the shared reach are not listed under each command.
async function typedHelp(): Promise<void> {
    // Given - a program with aliases and a table of help requests
    const told = await tell(typing(), helping);

    // Then - each help page uses the command as typed and returns the expected exit and streams
    expect(told).toStrictEqual(wanted(helping));
}

async function singleWord(): Promise<void> {
    // Given - one exception lets a noun stand for the full command
    const program = new Program({
        alone: new Set(['well']),
        calls: [draw],
        excepted: { well: 'well.draw' },
        name: 'demo',
    });

    const typedAlone: readonly Case[] = [
        [
            'the list names it by the noun alone',
            [],
            0,
            'demo <brick> <verb> <inputs> [--json] [--help]\n\n  well: Draw from the well.\n',
            '',
        ],
    ];

    // When - list the commands without a verb
    const told = await tell(program, typedAlone);

    // Then - the help lists well by itself with its description
    expect(told).toStrictEqual(wanted(typedAlone));
}

describe('usage', () => {
    test('a call confirmed by a name it may leave out asks that name typed again, or the machine name when none is named', async () => {
        // Given - a call that refreshes one thing named, or everything on the machine, asked with each word
        const refresher = machined(refresh());
        const program = demo([refresher]);
        const told = await tell(program, refreshed);
        const context = given(background());
        const yes = await failure(refresh().invoke(context, '{"name":"letter"}'));
        const said = help('demo', refresher.meta());

        // Then - a declaration that names an argument it may leave out is bound; one named is
        // Then - confirmed by its name typed again, none named by the machine's, and a yes never confirms either
        expect(refusedLeftOut()).toBe(false);
        expect(told).toStrictEqual(wanted(refreshed));
        expect(yes?.mode.code).toBe('confirmation.name-needed');
        expect(said).toContain(
            '  --confirm: type <name> again to confirm what the call does, or <machine> when no <name> is named; without it the call says what it would do and stops',
        );
    });

    test('testTheHelpNamesEachCommandAsItIsTyped', typedHelp);

    test('a call the exceptions name by its own noun is typed by that word alone', singleWord);

    test('an input left unsaid is in no help nor usage, and the call still reads it', async () => {
        // Given - a call one of whose flags no build can serve
        const meta = {
            answers: wire.text(),
            errors: [],
            example: 'specimen keep',
            inputs: {
                kind: { help: 'what it is', how: 'flag' },
                service: { help: 'whose it is', how: 'flag', unsaid: true },
            },
            mark: 'reads',
            name: 'specimen.keep',
            summary: 'Keep a thing.',
        } as const;
        const keep = bind(meta, async (_context, input) => await Promise.resolve(input.service));

        // When - its help is read, and the flag is sent
        const read = help('demo', keep.meta());
        const sent = await keep.invoke(background(), marshal({ service: 'forge' }));

        // Then - the other flag alone is said, and the call heard this one
        expect([read.includes('--kind'), read.includes('service'), sent]).toStrictEqual([
            true,
            false,
            'forge',
        ]);
    });

    test.each([
        [
            'a machine confirms by its mark',
            { marked: (input: { seen: string }) => input.seen },
            true,
        ],
        ['no machine confirms by a mark', {}, false],
    ])('a named call that %s says where a yes is read, and no other does', (_what, more, says) => {
        // Given - a call that deletes one thing, by its name or by its mark
        const gone = bind(
            {
                answers: wire.text(),
                confirm: () => ({ consequence: 'it is deleted' }),
                errors: [],
                example: 'specimen delete letter',
                inputs: {
                    name: { help: 'which one', how: 'argument' },
                    seen: { help: 'its mark', how: 'flag' },
                },
                mark: 'confirm',
                name: 'specimen.delete',
                names: 'name',
                scope: { needs: 'machines:manage', tells: (answer: string) => answer, ...more },
                summary: 'Delete it.',
            },
            async (_context, input) => await Promise.resolve(input.name),
        );

        // When - its help is read
        const read = help('demo', gone.meta());

        // Then - the yes is written after the mark, or nowhere
        const seen = says ? '[--seen <seen> [--yes]]' : '[--seen <seen>]';
        expect(read).toContain(`delete <name> ${seen} [--confirm <name>]`);
        expect(read.includes('--yes: only after --seen')).toBe(says);
    });
});
