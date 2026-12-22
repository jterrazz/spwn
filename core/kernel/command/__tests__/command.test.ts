import { ask, bind, Router, unknown } from '../../call/call.ts';
import type { Handler, Input, Meta, Reads } from '../../call/call.ts';
import { documentOf } from '../../call/inputs.ts';
import { marshal, Raw } from '../../call/json.ts';
import { background } from '../../confirmation/context.ts';
import { wire } from '../../schema/schema.ts';
import { Program } from '../command.ts';
import { help } from '../usage.ts';
import {
    burn,
    burnInputs,
    greet,
    greetHelp,
    shred,
    status,
    tail,
    tally,
} from './__setup__/specimens.ts';
import { demo, failure, tell, wanted, wrong } from './__setup__/told.ts';
import type { Case } from './__setup__/told.ts';

const hello = '{"text":"hello ada","heard":[{"rank":1,"who":"ada"}]}\n';
const open = '{"text":"open","heard":null}\n';
const greetUsage = 'command.bad-usage: demo specimen greet <name> [--voice <voice>] [--json]';

const declared: readonly Case[] = [
    [
        'the index lists every call',
        [],
        0,
        'demo <brick> <verb> <inputs> [--json] [--help]\n\n  specimen greet: Greet someone.\n',
        '',
    ],
    ['help is the declaration', ['specimen', 'greet', '--help'], 0, greetHelp, ''],
    [
        'a document',
        ['specimen', 'greet', 'ada', '--voice=!'],
        0,
        '{"text":"hello ada!","heard":[{"rank":1,"who":"ada"}]}\n',
        '',
    ],
    ['a declared failure', ['specimen', 'greet', ''], 2, '', 'specimen.nobody'],
    ['an unknown command', ['specimen', 'shout'], 2, '', 'command.unknown: specimen shout'],
    [
        'a missing argument',
        ['specimen', 'greet'],
        2,
        '',
        'command.bad-usage: missing <name>. Usage: demo specimen greet <name> [--voice <voice>] [--json]',
    ],
    [
        'an unknown flag',
        ['specimen', 'greet', 'ada', '--colour', 'red'],
        2,
        '',
        wrong(greetUsage, '--colour is not an option here'),
    ],
    [
        'a flag with no value',
        ['specimen', 'greet', 'ada', '--voice'],
        2,
        '',
        wrong(greetUsage, '--voice needs a value'),
    ],
];

const exceptions = {
    'engine status': 'specimen.greet',
    gone: 'specimen.gone',
    hello: 'specimen.greet',
    say: 'engine.status',
    'say hi': 'specimen.greet',
    specimen: 'engine.status',
};

const excepted: readonly Case[] = [
    ['a word the exceptions name', ['hello', 'ada'], 0, hello, ''],
    ['two words the exceptions name', ['say', 'hi', 'ada'], 0, hello, ''],
    ['its call by its own name still', ['specimen', 'greet', 'ada'], 0, hello, ''],
    ['a noun the exceptions name, alone', ['specimen'], 0, open, ''],
    ['a word they do not name', ['status'], 0, open, ''],
    ['an exception whose call is not there', ['gone'], 2, '', 'command.unknown: gone'],
    ['one word the exceptions name, alone', ['say'], 0, open, ''],
    ['two words named over their call', ['engine', 'status', 'ada'], 0, hello, ''],
];

const tailUsage = 'command.bad-usage: demo specimen tail [--follow] [--json]';
const counted = '{"seen":1}\n{"seen":2}\n';

const burnHelp = `demo specimen burn <name> [--yes] [--json]

Burn something.

Inputs
  <name>: what is burnt
  --yes: confirm what the call does; without it the call says what it would do and stops

Example
  demo specimen burn letter --yes
`;

const destroying: readonly Case[] = [
    [
        'without the word, the loss is listed and nothing runs',
        ['specimen', 'burn', 'letter'],
        2,
        '',
        'confirmation.needed: letter and every copy of it',
    ],
    ['with the word', ['specimen', 'burn', 'letter', '--yes'], 0, '{"name":"letter"}\n', ''],
    ['the help states the word', ['specimen', 'burn', '--help'], 0, burnHelp, ''],
    ['a watch, a document a change', ['specimen', 'tally'], 0, counted, ''],
    ['a follow not asked answers once', ['specimen', 'tail'], 0, '{"seen":1}\n', ''],
    [
        'the word after a switch is no value of it',
        ['specimen', 'tail', '--follow', 'specimen'],
        2,
        '',
        tailUsage,
    ],
    ['a follow asked answers each part', ['specimen', 'tail', '--follow'], 0, counted, ''],
    [
        'a switch given a value is refused',
        ['specimen', 'tail', '--follow=yes'],
        2,
        '',
        wrong(tailUsage, '--follow takes no value'),
    ],
    [
        'a plan is said before the word, and nothing runs',
        ['specimen', 'shred', 'letter', '--plan'],
        0,
        '{"steps":["shred letter"],"writes":[]}\n',
        '',
    ],
    [
        'a call with no plan refuses one',
        ['specimen', 'burn', 'letter', '--plan'],
        2,
        '',
        'command.bad-usage: --plan is not an option here. Usage: demo specimen burn <name> [--yes] [--json]',
    ],
    [
        'without a plan, the call that plans still asks',
        ['specimen', 'shred', 'letter'],
        2,
        '',
        'confirmation.needed: letter',
    ],
];

// value: what a program answered to some words, as a face is handed it: each answer, the words of the machinery or
// the call with its document as JSON; then the failure, by its code and what it is about.
async function answered(
    calls: readonly Handler[],
    args: readonly string[],
): Promise<readonly [said: readonly string[], refusal: string]> {
    const said: string[] = [];
    const failed = await failure(
        demo(calls).answer(background(), args, (answer) => {
            said.push(
                answer.words === '' ? `${answer.call} ${marshal(answer.document)}` : answer.words,
            );
        }),
    );
    return [said, failed === undefined ? '' : `${failed.mode.code}: ${failed.subject}`];
}

const answering: readonly (readonly [string, readonly string[], readonly string[], string])[] = [
    [
        'the index',
        [],
        [
            'demo <brick> <verb> <inputs> [--json] [--help]\n\n  specimen greet: Greet someone.\n  specimen tally: Count, and say so each time.\n',
        ],
        '',
    ],
    ['the help', ['specimen', 'greet', '--help'], [greetHelp], ''],
    [
        'a document',
        ['specimen', 'greet', 'ada', '--voice', '!'],
        ['specimen.greet {"text":"hello ada!","heard":[{"rank":1,"who":"ada"}]}'],
        '',
    ],
    [
        'a watch, at each turn',
        ['specimen', 'tally'],
        ['specimen.tally {"seen":1}', 'specimen.tally {"seen":2}'],
        '',
    ],
    ['a declared failure', ['specimen', 'greet', ''], [], 'specimen.nobody: '],
    ['an unknown command', ['specimen', 'shout'], [], 'command.unknown: specimen shout'],
    [
        'a flag with no value',
        ['specimen', 'greet', 'ada', '--voice'],
        [],
        wrong(greetUsage, '--voice needs a value'),
    ],
];

// value: an input as a hand-written meta lists it, every mark it does not name false.
function listed(named: Partial<Input> & { readonly help: string; readonly name: string }): Input {
    return {
        argument: false,
        many: false,
        on: false,
        optional: false,
        rest: false,
        short: '',
        switch: false,
        ...named,
    };
}

const onInputs = {
    machine: { help: 'the machine it acts on', how: 'on' },
    key: { help: 'one key', how: 'argument-optional' },
} as const;

const onMeta: Meta = {
    acts: false,
    answers: wire.any(),
    confirms: false,
    declared: onInputs,
    erases: '',
    errors: [],
    example: 'specimen read --on dev',
    far: false,
    follows: false,
    here: undefined,
    inputs: [
        listed({ help: 'the machine it acts on', name: 'machine', on: true }),
        listed({ argument: true, help: 'one key', name: 'key', optional: true }),
    ],
    name: 'specimen.read',
    names: '',
    plans: false,
    reads: documentOf(onInputs),
    summary: 'Read.',
    watch: false,
    when: '',
    word: '',
};

// value: a call answered on a machine, as the core gives one: its first input is the machine `--on` names, and it
// answers the document it was asked with.
const onMachine: Handler = {
    invoke: async (_context, raw) => await Promise.resolve(new Raw(raw)),
    meta: () => onMeta,
};

const placed: readonly Case[] = [
    ['--on', ['specimen', 'read', '--on', 'dev'], 0, '{"machine":"dev"}\n', ''],
    [
        '--on=',
        ['specimen', 'read', 'colour', '--on=dev'],
        0,
        '{"key":"colour","machine":"dev"}\n',
        '',
    ],
    ['none', ['specimen', 'read'], 0, '{}\n', ''],
    [
        'a word',
        ['specimen', 'read', 'dev', 'colour'],
        2,
        '',
        'command.bad-usage: demo specimen read [<key>] [--on <machine>] [--json]',
    ],
    [
        'a call that acts on none',
        ['specimen', 'greet', 'ada', '--on', 'dev'],
        2,
        '',
        wrong(greetUsage, '--on is not an option here'),
    ],
];

describe('command', () => {
    test('testOneDeclarationGivesTheCommandAndItsHelp', async () => {
        // Given - a program of greet, and the words of each command
        const told = await tell(demo([greet]), declared);

        // Then - each is told what the declaration says
        expect(told).toStrictEqual(wanted(declared));
    });

    test('testTheWordsOfACommandNameTheCallAnAnswerReaches', () => {
        // Given - a program with exceptions, one naming a call it does not hold
        const named = new Program({
            calls: [greet, status],
            excepted: { gone: 'specimen.gone', 'say hi': 'specimen.greet' },
            name: 'demo',
        });
        const cases: readonly (readonly [readonly string[], string, boolean])[] = [
            [['say', 'hi', 'ada', '--voice', 'loud'], 'specimen.greet', true],
            [['status', '--json'], 'engine.status', true],
            [['gone'], '', false],
            [['--help'], '', false],
        ];

        // Then - each names the call an answer reaches, or none
        const reached = cases.map(([args]) => [args, ...named.named(args)] as const);
        expect(reached).toStrictEqual([...cases]);
    });

    test('testACommandTheExceptionsNameIsTheCallTheyGiveIt', async () => {
        // Given - exceptions of one word and of two, over a call's own name and over the engine's
        const named = new Program({ calls: [greet, status], excepted: exceptions, name: 'demo' });
        const told = await tell(named, excepted);

        // Then - the longest command wins, and an exception is the call it gives and no other
        expect(told).toStrictEqual(wanted(excepted));
    });

    test('testAProgramAnswersAndWritesNothing', async () => {
        // Given - the words of the index, a help, a document, a watch, a failure and two refusals
        const got = await Promise.all(
            answering.map(
                async ([name, args]) => [name, ...(await answered([greet, tally], args))] as const,
            ),
        );

        // Then - each is handed to the face, and nothing is written
        expect(got).toStrictEqual(
            answering.map(([name, , said, refusal]) => [name, said, refusal] as const),
        );
    });

    test('testADestructiveCallAsksAndAWatchKeepsAnswering', async () => {
        // Given - a call that destroys, a watch, a follow and a call that plans, each asked several ways
        const told = await tell(demo([burn, tally, tail, shred]), destroying);

        // Then - each is told as its declaration says
        expect(told).toStrictEqual(wanted(destroying));
    });

    test('testABrickAsksAnotherThroughItsDeclaration', async () => {
        // Given - burn's declaration, asked of a router that lists no brick, then of one that lists it
        const declaration: Reads<typeof burnInputs, { readonly name: string }> = {
            answers: wire.document('', { name: wire.text() }),
            errors: [],
            example: 'specimen burn letter',
            inputs: burnInputs,
            mark: 'reads',
            name: 'specimen.burn',
            summary: 'Burn something.',
        };
        const router = new Router();
        const none = await failure(ask(background(), router, declaration, { name: 'letter' }));
        router.list(bind(declaration, async (_context, input) => ({ name: input.name })));
        const answer = await ask(background(), router, declaration, { name: 'letter' });

        // Then - no brick answers it, then the listed one does
        expect(none?.mode.code).toBe(unknown.code);
        expect(answer).toStrictEqual({ name: 'letter' });
    });

    test('testTheMachineACommandActsOnIsNamedByOn', async () => {
        // Given - a call that acts on a machine and one that does not, asked with `--on` and without it
        const named = demo([onMachine, greet]);
        const acting: readonly (readonly [readonly string[], boolean, boolean])[] = [
            [['specimen', 'read'], true, false],
            [['specimen', 'read', '--on', 'dev'], true, true],
            [['specimen', 'greet', 'ada'], false, false],
            [['specimen', 'shout'], false, false],
        ];
        const read = help('demo', onMeta);
        const told = await tell(named, placed);
        const acts = acting.map(([args]) => [args, ...named.on(args)] as const);

        // Then - the machine is read from `--on` alone, and the help says it
        expect(told).toStrictEqual(wanted(placed));
        expect(acts).toStrictEqual([...acting]);
        expect(read).toBe(
            'demo specimen read [<key>] [--on <machine>] [--json]\n\nRead.\n\nInputs\n  --on <machine>: the machine it acts on\n  <key>: one key\n\nExample\n  demo specimen read --on dev\n',
        );
    });
});
