import { bind } from '../../call/call.ts';
import type { Handler } from '../../call/call.ts';
import { given, isGiven, named, typedOf } from '../../confirmation/confirmation.ts';
import { background } from '../../confirmation/context.ts';
import { shownOf } from '../../confirmation/known.ts';
import { needsConfirmation } from '../../failure/failure.ts';
import { wire } from '../../schema/schema.ts';
import { help } from '../usage.ts';
import { worded } from '../word.ts';
import { across } from './__setup__/connection.ts';
import { burn, burnInputs, erase, machined, tidy, tidyInputs } from './__setup__/specimens.ts';
import type { Greeting } from './__setup__/specimens.ts';
import { demo, failure, tell, wanted } from './__setup__/told.ts';
import type { Case } from './__setup__/told.ts';

const wipe = bind(
    {
        confirm: () => ({ consequence: 'everything' }),
        answers: wire.any(),
        errors: [],
        example: 'specimen wipe --confirm wipe',
        inputs: {},
        mark: 'confirm',
        name: 'specimen.wipe',
        summary: 'Wipe everything, once the word is typed again.',
        word: 'wipe',
    },
    async (): Promise<Greeting> => await Promise.resolve({ text: 'wiped', heard: null }),
);

const publish = bind(
    {
        confirm: (input) => ({ consequence: `${input.name} read by everyone` }),
        answers: wire.any(),
        errors: [],
        example: 'specimen publish letter --to everyone --confirm everyone',
        inputs: {
            name: { help: 'what is published', how: 'argument' },
            to: { help: 'who reads it: friends or everyone', how: 'flag' },
        },
        mark: 'confirm',
        name: 'specimen.publish',
        summary: 'Publish something to friends, or to everyone once everyone is typed again.',
        when: 'to',
        word: 'everyone',
    },
    async (_context, input) => await Promise.resolve(input),
);

const base = {
    answers: wire.any(),
    errors: [],
    example: 'specimen it',
    name: 'specimen.it',
    summary: 'It.',
} as const;

const confirm = (): { consequence: string } => ({ consequence: 'it' });

const same = async <T>(_context: unknown, input: T): Promise<T> => await Promise.resolve(input);

const nothing = async (): Promise<Greeting> => await Promise.resolve({ text: '', heard: null });

// value: whether a binding is refused when the program is composed.
function refused(binding: () => unknown): boolean {
    try {
        binding();
        return false;
    } catch {
        return true;
    }
}

async function codeOf(handler: Handler, context = background(), raw = ''): Promise<string> {
    const failed = await failure(handler.invoke(context, raw));
    return failed?.mode.code ?? '';
}

const tidyUsage =
    'command.bad-usage: demo specimen tidy <name> [--on <machine>] [--remove] [--yes | --remove --confirm <machine>] [--json]';
const on = ['specimen', 'tidy', 'letter', '--on', 'dev'];

const tidied: readonly Case[] = [
    ['without the switch, a yes', [...on, '--yes'], 0, '{"name":"letter","remove":""}\n', ''],
    ['without the switch, no word', on, 2, '', 'confirmation.needed: letter is tidied'],
    ['without the switch, a name typed', [...on, '--confirm', 'dev'], 2, '', tidyUsage],
    ['the switch and a yes alone', [...on, '--remove', '--yes'], 2, '', tidyUsage],
    [
        'the switch and no word',
        [...on, '--remove'],
        2,
        '',
        'confirmation.name-needed: letter is tidied',
    ],
    [
        'the switch and the machine typed',
        [...on, '--remove', '--confirm', 'dev'],
        0,
        '{"name":"letter","remove":"true"}\n',
        '',
    ],
    [
        'the switch and another name typed',
        [...on, '--remove', '--confirm', 'lab'],
        2,
        '',
        'confirmation.mismatch: lab, where the command acts on dev',
    ],
    [
        'the switch and the thing typed',
        [...on, '--remove', '--confirm', 'letter'],
        2,
        '',
        'confirmation.mismatch: letter, where the command acts on dev',
    ],
    [
        'on This Mac, a name typed',
        ['specimen', 'tidy', 'letter', '--remove', '--confirm', 'macbook'],
        2,
        '',
        'confirmation.name-needed: letter is tidied',
    ],
];

const eraseUsage = 'command.bad-usage: demo specimen erase <name> [--confirm <name>] [--json]';
const erased = '{"name":"letter"}\n';

const byName: readonly Case[] = [
    [
        'without the name, the loss is listed',
        ['specimen', 'erase', 'letter'],
        2,
        '',
        'confirmation.name-needed: letter and what it held',
    ],
    ['the name typed again', ['specimen', 'erase', 'letter', '--confirm', 'letter'], 0, erased, ''],
    [
        'the name typed before the argument',
        ['specimen', 'erase', '--confirm=letter', 'letter'],
        0,
        erased,
        '',
    ],
    [
        'another name typed',
        ['specimen', 'erase', 'letter', '--confirm', 'parcel'],
        2,
        '',
        'confirmation.mismatch: parcel',
    ],
    [
        'an empty name typed',
        ['specimen', 'erase', 'letter', '--confirm='],
        2,
        '',
        'confirmation.mismatch',
    ],
    ['the yes of another call', ['specimen', 'erase', 'letter', '--yes'], 2, '', eraseUsage],
    [
        'no name after --confirm',
        ['specimen', 'erase', 'letter', '--confirm'],
        2,
        '',
        'command.bad-usage: specimen erase letter --confirm',
    ],
    [
        'a name for a call confirmed by yes',
        ['specimen', 'burn', 'letter', '--confirm', 'letter'],
        2,
        '',
        'command.bad-usage: demo specimen burn <name> [--yes] [--json]',
    ],
];

const wipeUsage = 'command.bad-usage: demo specimen wipe [--confirm wipe] [--json]';

const wiped: readonly Case[] = [
    [
        'its word typed',
        ['specimen', 'wipe', '--confirm', 'wipe'],
        0,
        '{"text":"wiped","heard":null}\n',
        '',
    ],
    ['no word', ['specimen', 'wipe'], 2, '', 'confirmation.word-needed: wipe: everything'],
    [
        'another word',
        ['specimen', 'wipe', '--confirm', 'clean'],
        2,
        '',
        'confirmation.mismatch: clean',
    ],
    ['a yes', ['specimen', 'wipe', '--yes'], 2, '', wipeUsage],
    ['the word, empty', ['specimen', 'wipe', '--confirm='], 2, '', 'confirmation.mismatch'],
];

const publishUsage =
    'command.bad-usage: demo specimen publish <name> [--to <to>] [--confirm everyone] [--json]';
const to = ['specimen', 'publish', 'letter', '--to'];

const published: readonly Case[] = [
    ['to friends, no word', [...to, 'friends'], 0, '{"name":"letter","to":"friends"}\n', ''],
    ['to friends, the word', [...to, 'friends', '--confirm', 'everyone'], 2, '', publishUsage],
    [
        'to everyone, no word',
        [...to, 'everyone'],
        2,
        '',
        'confirmation.word-needed: everyone: letter read by everyone',
    ],
    ['to everyone, a yes', [...to, 'everyone', '--yes'], 2, '', publishUsage],
    [
        'to everyone, another word',
        [...to, 'everyone', '--confirm', 'letter'],
        2,
        '',
        'confirmation.mismatch: letter',
    ],
    [
        'to everyone, the word',
        [...to, 'everyone', '--confirm', 'everyone'],
        0,
        '{"name":"letter","to":"everyone"}\n',
        '',
    ],
];

const tidyBase = { ...base, inputs: tidyInputs } as const;
const after = { first: { how: 'argument-optional' }, second: { how: 'argument' } } as const;

describe('word', () => {
    test('only a bare yes gives consent, even when the switch is repeated', async () => {
        // Given - a call that normally accepts a yes and counts every invocation
        const seen: string[] = [];
        const program = demo([
            {
                meta: () => burn.meta(),
                invoke: async (context, raw) => {
                    seen.push(raw);
                    return await burn.invoke(context, raw);
                },
            },
        ]);
        const command = ['specimen', 'burn', 'letter'];
        const flags = [
            ['--yes=false'],
            ['--yes=no'],
            ['--yes=anything'],
            ['--yes=true'],
            ['--yes='],
            ['--yes=='],
            ['--yes', '--yes=false'],
            ['--yes=no', '--yes'],
            ['--yes=', '--yes', '--'],
        ];

        // When - each valued form is tried, then one bare yes
        const attempts = await Promise.all(
            flags.map(async (words) => await program.told(background(), [...command, ...words])),
        );
        const accepted = await program.told(background(), [...command, '--yes']);

        // Then - even an empty value is refused before the call hears anything
        expect(attempts).toStrictEqual(
            flags.map(() => [2, '', 'command.bad-usage: --yes takes no value']),
        );
        expect(accepted[0]).toBe(0);
        expect(seen).toStrictEqual(['{"name":"letter"}']);
    });

    test('testAnErasingSwitchAsksTheMachinesNameTypedAgain', async () => {
        // Given - tidy on a machine, its erasing switch given or not, with a yes, a name typed, or nothing
        const erasing = '{"name":"letter","remove":"true"}';
        const told = await tell(demo([machined(tidy)]), tidied);
        const yes = await codeOf(tidy, given(background()), erasing);
        const typed = await tidy.invoke(named(background(), 'dev'), erasing);
        const said = help('demo', machined(tidy).meta());

        // Then - the switch is confirmed by the machine's name alone, never by a yes from any surface
        expect(told).toStrictEqual(wanted(tidied));
        expect([yes, typed]).toStrictEqual([
            'confirmation.name-needed',
            { name: 'letter', remove: 'true' },
        ]);
        expect(said).toContain('--confirm: with --remove, type <machine> again');
        expect([
            refused(() => bind({ ...tidyBase, confirm, erases: 'purge', mark: 'confirm' }, same)),
            refused(() => bind({ ...tidyBase, confirm, erases: 'name', mark: 'confirm' }, same)),
            // @ts-expect-error -- a call that asks no word erases nothing
            refused(() => bind({ ...tidyBase, erases: 'remove', mark: 'reads' }, same)),
        ]).toStrictEqual([true, true, true]);
    });

    test('testANamedCallIsConfirmedByItsNameTypedAgain', async () => {
        // Given - a call confirmed by its name, asked with that name, another, none, or a yes
        const told = await tell(demo([erase, burn]), byName);
        const said = help('demo', erase.meta());

        // Then - the name typed again confirms it, and nothing else does
        expect(told).toStrictEqual(wanted(byName));
        expect(said).toContain(
            '  --confirm: type <name> again to confirm what the call does; without it the call says what it would do and stops',
        );
    });

    test('testACallWithNoArgumentIsConfirmedByItsWordTypedAgain', async () => {
        // Given - a call confirmed by its word, here and across the socket, and words it cannot be confirmed by
        const here = await tell(demo([wipe]), wiped);
        const there = await tell(demo(across([wipe])), wiped);
        const asked = demo(across([wipe])).answer(
            background(),
            ['specimen', 'wipe'],
            () => undefined,
        );
        const failed = await failure(asked);
        const said = help('demo', wipe.meta());

        // Then - the word confirms it the same on both sides, and nothing else does
        expect([here, there]).toStrictEqual([wanted(wiped), wanted(wiped)]);
        expect(failed?.subject).toBe('wipe: everything');
        expect(failed?.mode.repair).toContain('--confirm and the word its usage writes');
        expect(said).toContain(
            '  --confirm: type wipe again to confirm what the call does; without it the call says what it would do and stops',
        );
        expect([
            // @ts-expect-error -- a call that destroys nothing asks no word
            refused(() => bind({ ...base, inputs: {}, mark: 'reads', word: 'wipe' }, nothing)),
            refused(() =>
                bind({ ...base, confirm, inputs: {}, mark: 'confirm', word: 'wipe all' }, nothing),
            ),
            refused(() =>
                bind(
                    {
                        ...base,
                        confirm,
                        inputs: burnInputs,
                        mark: 'confirm',
                        names: 'name',
                        word: 'erase',
                    },
                    same,
                ),
            ),
        ]).toStrictEqual([true, true, true]);
    });

    test('testAYesNeverGivesTheWordOfACallThatAsksANameTyped', async () => {
        // Given - a call that asks a name and one that asks a word, each handed a yes by another surface
        const yes = given(background());
        const name = await failure(erase.invoke(yes, '{"name":"letter"}'));
        const word = await failure(wipe.invoke(yes, '{}'));

        // Then - each still asks its word
        expect([name?.mode.type, word?.mode.type]).toStrictEqual([
            needsConfirmation,
            needsConfirmation,
        ]);
    });

    test('testADeclarationTheCommandCannotReadIsRefusedWhenItIsBound', () => {
        // Given - declarations a command cannot read

        // Then - each is refused when it is bound, and the compiler refuses the one with no word
        expect([
            refused(() => bind({ ...base, inputs: after, mark: 'reads' }, same)),
            refused(() =>
                bind(
                    { ...base, confirm, inputs: burnInputs, mark: 'confirm', names: 'voice' },
                    same,
                ),
            ),
            // @ts-expect-error -- a call that destroys nothing is confirmed by no name
            refused(() => bind({ ...base, inputs: {}, mark: 'reads', names: 'name' }, same)),
        ]).toStrictEqual([true, true, true]);
    });

    test('testAWordAskedWhenAnInputHoldsIt', async () => {
        // Given - a call whose word is asked when its input holds it, here and across the socket
        const here = await tell(demo([publish]), published);
        const there = await tell(demo(across([publish])), published);
        const wordless = await codeOf(publish, background(), '{"name":"letter","To":"everyone"}');
        const said = help('demo', publish.meta());

        // Then - the word is asked then and only then, and a caller with no word is refused it
        expect([here, there]).toStrictEqual([wanted(published), wanted(published)]);
        expect(wordless).toBe('confirmation.word-needed');
        expect(said).toContain('  --confirm: with --to everyone, type everyone again');
    });
});

describe('marked', () => {
    test.each([
        ['a yes', { named: false, seen: 'm', typed: '', yes: true }, [true, '', 'm']],
        ['a name typed', { named: true, seen: 'm', typed: 'mini', yes: false }, [true, 'mini', 'm']],
        ['a name no question asked', { named: true, typed: 'mini', yes: false }, [false, 'mini', '']],
    ] as const)('a call that asks a yes reads %s with the mark it answers', (_what, said, held) => {
        // Given - a call that asks a plain yes
        const yes = bind({ ...base, confirm, inputs: {}, mark: 'confirm' }, nothing);

        // When - a face hands its word
        const read = worded(background(), yes.meta(), '{}', said);

        // Then - the mark goes with the word, and a name typed counts only at a question that carried one
        expect([isGiven(read), typedOf(read), shownOf(read)]).toStrictEqual([...held]);
    });
});
