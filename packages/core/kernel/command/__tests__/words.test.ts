import { bind } from '../../call/call.ts';
import { wire } from '../../schema/schema.ts';
import { help } from '../usage.ts';
import { byMark, gone } from './support/marked.ts';
import { demo, tell, unread, wanted, wrong } from './support/told.ts';
import type { Case } from './support/told.ts';

const same = async <T>(_context: unknown, input: T): Promise<T> => await Promise.resolve(input);

const gather = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen gather lab --guests neo --guests ada',
        inputs: {
            name: { help: 'what is gathered', how: 'argument' },
            guests: { held: 'list', help: 'one who joins', how: 'flag', short: 'g' },
            voice: { help: 'how it is said', how: 'flag' },
        },
        mark: 'reads',
        name: 'specimen.gather',
        summary: 'Gather some in one place.',
    },
    same,
);

const turn = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen turn lamp -m dev',
        inputs: {
            part: { help: 'what is turned', how: 'argument' },
            machine: { help: 'where it is turned', how: 'flag', short: 'm' },
        },
        mark: 'reads',
        name: 'specimen.turn',
        summary: 'Turn a part on one machine.',
    },
    same,
);

const settle = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen settle lab north',
        former: { nest: '--nest is gone: type `demo specimen open <path>`' },
        inputs: {
            name: { help: 'who settles', how: 'argument' },
            place: { help: 'where', how: 'argument' },
        },
        mark: 'acts',
        name: 'specimen.settle',
        summary: 'Settle one somewhere.',
    },
    same,
);

const read = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen read -f',
        inputs: { follow: { help: 'keep answering', how: 'switch', short: 'f' } },
        mark: 'reads',
        name: 'specimen.read',
        summary: 'Read what was written.',
    },
    same,
);

const hold = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen hold until 18:00 --lid',
        inputs: {
            for: { help: 'how long', how: 'words' },
            lid: { help: 'with the lid closed', how: 'switch' },
            voice: { help: 'how it is said', how: 'flag' },
        },
        mark: 'reads',
        name: 'specimen.hold',
        summary: 'Hold a part for a while.',
    },
    same,
);

const run = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen run dev -- uname -a',
        inputs: {
            machine: { help: 'where', how: 'argument' },
            command: { held: 'list', help: 'what runs', how: 'words' },
            lid: { help: 'with the lid closed', how: 'switch' },
        },
        mark: 'reads',
        name: 'specimen.run',
        summary: 'Run a command somewhere.',
    },
    same,
);

const look = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen look letter',
        inputs: {
            name: {
                help: 'what is looked at; everything when none is named',
                how: 'argument-optional',
            },
        },
        mark: 'reads',
        name: 'specimen.look',
        summary: 'Look at one thing, or at everything.',
    },
    same,
);

const gatherUsage =
    'command.bad-usage: demo specimen gather <name> [--guests|-g <guests>]... [--voice <voice>] [--json]';
const both = '{"name":"lab","guests":["neo","ada"],"voice":""}\n';

const gathered: readonly Case[] = [
    [
        'each value in its order',
        ['specimen', 'gather', 'lab', '--guests', 'neo', '--guests=ada'],
        0,
        both,
        '',
    ],
    ['by its letter', ['specimen', 'gather', 'lab', '-g', 'neo', '-g', 'ada'], 0, both, ''],
    [
        'a comma is a letter',
        ['specimen', 'gather', 'lab', '--guests', 'neo,ada'],
        0,
        '{"name":"lab","guests":["neo,ada"],"voice":""}\n',
        '',
    ],
    ['none', ['specimen', 'gather', 'lab'], 0, '{"name":"lab","guests":null,"voice":""}\n', ''],
    [
        'another flag given again',
        ['specimen', 'gather', 'lab', '--voice', 'low', '--voice', 'loud'],
        0,
        '{"name":"lab","guests":null,"voice":"loud"}\n',
        '',
    ],
    [
        'its name and its letter',
        ['specimen', 'gather', 'lab', '--guests', 'neo', '-g', 'ada'],
        2,
        '',
        gatherUsage,
    ],
];

const turnUsage = 'command.bad-usage: demo specimen turn <part> [--machine|-m <machine>] [--json]';
const lamp = '{"part":"lamp","machine":"dev"}\n';

const turned: readonly Case[] = [
    ['by its letter', ['specimen', 'turn', 'lamp', '-m', 'dev'], 0, lamp, ''],
    ['by its name', ['specimen', 'turn', 'lamp', '--machine', 'dev'], 0, lamp, ''],
    ['the letter before a word', ['specimen', 'turn', '-m', 'dev', 'lamp'], 0, lamp, ''],
    ['both', ['specimen', 'turn', 'lamp', '-m', 'dev', '--machine', 'lab'], 2, '', turnUsage],
    [
        'a letter it does not say',
        ['specimen', 'turn', 'lamp', '-x', 'dev'],
        2,
        '',
        unread(turnUsage, '-x'),
    ],
    [
        'its letter with no value',
        ['specimen', 'turn', 'lamp', '-m'],
        2,
        '',
        wrong(turnUsage, '-m needs a value'),
    ],
];

const readUsage = 'command.bad-usage: demo specimen read [--follow|-f] [--json]';

const switched: readonly Case[] = [
    ['by its letter', ['specimen', 'read', '-f'], 0, '{"follow":"true"}\n', ''],
    ['by its name', ['specimen', 'read', '--follow'], 0, '{"follow":"true"}\n', ''],
    ['both', ['specimen', 'read', '-f', '--follow'], 2, '', readUsage],
    ['its letter takes no word', ['specimen', 'read', '-f', 'now'], 2, '', readUsage],
];

const holdUsage =
    'command.bad-usage: missing <for...>. Usage: demo specimen hold <for...> [--lid] [--voice <voice>] [--json]';

const held: readonly Case[] = [
    [
        'one word',
        ['specimen', 'hold', '4h', '--lid'],
        0,
        '{"for":"4h","lid":"true","voice":""}\n',
        '',
    ],
    [
        'a switch before the words',
        ['specimen', 'hold', '--lid', 'until', '18:00'],
        0,
        '{"for":"until 18:00","lid":"true","voice":""}\n',
        '',
    ],
    [
        'a flag after the words',
        ['specimen', 'hold', 'until', '18:00', '--voice', 'low'],
        0,
        '{"for":"until 18:00","lid":"","voice":"low"}\n',
        '',
    ],
    [
        'a valued yes in a flag value and after the separator stays text',
        ['specimen', 'hold', '--voice', '--yes=no', '--', '--yes=false'],
        0,
        '{"for":"--yes=false","lid":"","voice":"--yes=no"}\n',
        '',
    ],
    ['no words', ['specimen', 'hold', '--lid'], 2, '', holdUsage],
    [
        'a flag still takes a value',
        ['specimen', 'hold', '4h', '--voice'],
        2,
        '',
        'command.bad-usage: --voice needs a value. Usage: demo specimen hold <for...> [--lid] [--voice <voice>] [--json]',
    ],
];

const ran: readonly (readonly [string, readonly string[], number, string])[] = [
    [
        'words',
        ['specimen', 'run', 'dev', 'echo', 'a b', "'c'"],
        0,
        `{"machine":"dev","command":["echo","a b","'c'"],"lid":""}\n`,
    ],
    [
        'after a lone double dash',
        ['specimen', 'run', 'dev', '--lid', '--', 'ls', '-la', '--color', '--'],
        0,
        '{"machine":"dev","command":["ls","-la","--color","--"],"lid":"true"}\n',
    ],
    [
        'a semicolon is a word too',
        ['specimen', 'run', 'dev', '--', 'true;', 'rm', '-rf', '/'],
        0,
        '{"machine":"dev","command":["true;","rm","-rf","/"],"lid":""}\n',
    ],
    ['no words', ['specimen', 'run', 'dev', '--'], 2, ''],
];

const looked: readonly Case[] = [
    ['left out', ['specimen', 'look'], 0, '{"name":""}\n', ''],
    ['given', ['specimen', 'look', 'letter'], 0, '{"name":"letter"}\n', ''],
    [
        'two words',
        ['specimen', 'look', 'letter', 'parcel'],
        2,
        '',
        'command.bad-usage: demo specimen look [<name>] [--json]',
    ],
];

describe('words', () => {
    test('testAFlagOfManyValuesIsGivenOncePerValue', async () => {
        // Given - a flag held by a list, given by its name, its letter, both, or not at all
        const told = await tell(demo([gather]), gathered);

        // Then - each value is held in the order typed, and a name with its letter is refused
        expect(told).toStrictEqual(wanted(gathered));
    });

    test('testAFlagIsWrittenByItsLetterToo', async () => {
        // Given - a flag declared with a letter, written by either, both, or a letter it does not say
        const told = await tell(demo([turn]), turned);
        const said = help('demo', turn.meta());

        // Then - each is told as the declaration says, and the help says the letter
        expect(told).toStrictEqual(wanted(turned));
        expect(said).toContain('  --machine, -m: where it is turned\n');
    });

    test('testASwitchIsWrittenByItsLetterToo', async () => {
        // Given - a switch declared with a letter, written by either, both, or with a word after its letter
        const told = await tell(demo([read]), switched);
        const said = help('demo', read.meta());

        // Then - each is told as the declaration says, and the help says the letter
        expect(told).toStrictEqual(wanted(switched));
        expect(said).toContain('  --follow, -f: keep answering\n');
    });

    test('testTheLastArgumentMayTakeEveryWordLeft', async () => {
        // Given - the words as the last argument, a switch before or after them, and a flag after them
        const told = await tell(demo([hold]), held);
        const said = help('demo', hold.meta());

        // Then - the words are joined by one space, and the help says them as they are typed
        expect(told).toStrictEqual(wanted(held));
        expect(said).toContain('  <for...>: how long\n');
    });

    test('testWordsHeldByAListAreKeptEachAsOneWord', async () => {
        // Given - words held by a list, a quote and a space in one, and every word after a lone double dash
        const told = await tell(
            demo([run]),
            ran.map(([name, args, exit, answered]) => [name, args, exit, answered, ''] as const),
        );

        // Then - each word is kept as it was typed, never a flag
        const kept = told.map(([name, exit, answered]) => [name, exit, answered] as const);
        expect(help('demo', run.meta())).toContain(
            'demo specimen run <machine> <command...> [--lid] [--json]',
        );
        expect(kept).toStrictEqual(
            ran.map(([name, , exit, answered]) => [name, exit, answered] as const),
        );
    });

    test('testAnArgumentThatMayBeLeftOutIsLeftOutOnlyAtTheEnd', async () => {
        // Given - an argument that may be left out, left out, given, and given with one word too many
        const told = await tell(demo([look]), looked);

        // Then - it is left out only once every word is taken
        expect(told).toStrictEqual(wanted(looked));
    });

    test('testAnOptionTheCommandDroppedIsRefusedByWhatIsTypedNow', async () => {
        // Given - an old command: an option the call dropped, in place of an argument it asks now
        const [told] = await tell(demo([settle]), [
            ['dropped', ['specimen', 'settle', 'lab', '--nest', '/n'], 2, '', ''],
        ]);

        // Then - one sentence gives the new command, not the argument that lacks, and the help is silent on it
        expect(told?.join(' ')).toContain('--nest is gone: type `demo specimen open <path>`');
        expect(told?.join(' ')).not.toContain('missing');
        expect(help('demo', settle.meta())).not.toContain('nest');
    });

    test('a yes is read beside a mark, and is no option without one', async () => {
        // Given - a call that deletes by a name typed, or by a mark
        const said = await tell(demo([gone(byMark)]), [
            ['by its mark', ['specimen', 'delete', 'letter', '--seen', 'm', '--yes'], 2, '', ''],
            ['by a bare yes', ['specimen', 'delete', 'letter', '--yes'], 2, '', ''],
        ]);

        // Then - the first is read, a person asked the name still, and the second is told the yes is no option there
        const [marked, bare] = said.map((one) => one.join(' '));
        expect(marked).toContain('confirmation.name-needed');
        expect(bare).toContain('--yes is not an option here');
    });
});
