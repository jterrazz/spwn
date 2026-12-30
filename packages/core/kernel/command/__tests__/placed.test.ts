import { bind } from '../../call/call.ts';
import { wire } from '../../schema/schema.ts';
import { Program } from '../command.ts';
import { greet } from './support/specimens.ts';

const same = async <T>(_context: unknown, input: T): Promise<T> => await Promise.resolve(input);

const carry = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen carry ./a --into b',
        far: true,
        here: () => true,
        inputs: {
            from: { help: 'what is carried', how: 'argument', path: true },
            label: { help: 'what it is called', how: 'argument-optional' },
            into: { help: 'where it goes', how: 'flag', path: true, short: 'i' },
            voice: { help: 'how it is said', how: 'flag' },
            loud: { help: 'whether it is said loud', how: 'switch' },
        },
        mark: 'reads',
        name: 'specimen.carry',
        summary: 'Carry a file.',
    },
    same,
);

const check = bind(
    {
        answers: wire.any(),
        errors: [],
        example: 'specimen check a b',
        far: true,
        here: () => true,
        inputs: { files: { help: 'the files read', how: 'words', path: true } },
        mark: 'reads',
        name: 'specimen.check',
        summary: 'Check files.',
    },
    same,
);

const program = new Program({ calls: [carry, check, greet], name: 'demo' });

const place = (word: string): string => `/at/${word}`;

describe('placed', () => {
    // invariant: each value of an input declared `path` is handed to the place, where it was typed; every other word,
    // the command's own, an argument or a flag not declared `path`, a switch, `--on` and what follows `--`, is sent as
    // typed.
    test.each([
        [
            'an argument and a flag declared path, by its name',
            ['specimen', 'carry', 'Machinefile', 'lab', '--into', 'out', '--voice', 'v'],
            ['specimen', 'carry', '/at/Machinefile', 'lab', '--into', '/at/out', '--voice', 'v'],
        ],
        [
            'a flag declared path by its letter and with =',
            ['specimen', 'carry', '--loud', '-i', 'out', './x', '--into=o2'],
            ['specimen', 'carry', '--loud', '-i', '/at/out', '/at/./x', '--into=/at/o2'],
        ],
        [
            'every word an input of the rest takes',
            ['specimen', 'check', 'a', './b', '--on', 'dev'],
            ['specimen', 'check', '/at/a', '/at/./b', '--on', 'dev'],
        ],
        [
            'a call with no input declared path',
            ['specimen', 'greet', 'ada'],
            ['specimen', 'greet', 'ada'],
        ],
        ['words that name no call', ['nothing', 'here'], ['nothing', 'here']],
    ])('%s', placedWords);
});

function placedWords(_case: string, typed: string[], sent: string[]): void {
    // Given - a command line and a project directory
    const placed = program.placed(typed, place);

    // Then - only file arguments are rooted at the project and the other words retain their spelling
    expect(placed).toStrictEqual(sent);
}
