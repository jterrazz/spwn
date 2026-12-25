import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { hold, mostInput } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { noInput } from '../../../../hypervisor/contract/modes.ts';
import { thisMacBeside } from '../../../composition.ts';
import type { Ran } from '../../../contract/documents.ts';

const context = background();

// value: a secret of no shape the screen knows, on two lines, the second with no end.
const planted = ['orchid', 'lantern\n', 'velvet'].join('-');
const input = hold('', new TextEncoder().encode(planted));

// value: a command that says it ran, by the shell, the one program a proof may start for it.
const saying = ['sh', '-c', 'echo ran'];

type Guest = {
    readonly reached: ReturnType<typeof thisMacBeside>;
    readonly words: string[];
};

function handed(agent: 'cuts' | 'hands', given: undefined | Value): null | Uint8Array {
    const bytes = given?.reveal();
    if (bytes === undefined) {
        return null;
    }
    return agent === 'cuts' ? bytes.subarray(bytes.indexOf(0x0a) + 1) : bytes;
}

// value: a guest held by this computer's own shell, whose agent hands a command its input, or drops it as an agent
// that knows none does, or hands it without its first line; every word it is handed is written down.
function laid(agent: 'cuts' | 'drops' | 'hands'): Guest {
    const words: string[] = [];
    const run = async (
        _context: unknown,
        _name: string,
        command: readonly string[],
        given?: Value,
    ): Promise<Ran> => {
        words.push(...command);
        const done = Bun.spawnSync([...command], {
            env: { HOME: '/nowhere', PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdin: agent === 'drops' ? null : handed(agent, given),
            stdout: 'pipe',
        });
        const [errors, output] = [done.stderr.toString(), done.stdout.toString()];
        return await Promise.resolve({ errors, exit: done.exitCode ?? -1, output });
    };
    const reached = thisMacBeside(
        {
            home: { path: '/Users/admin' },
            mac: true,
            system: {
                programs: {
                    run: async (_context, command) => {
                        words.push(command.program, ...(command.args ?? []));
                        const said = new TextDecoder().decode(command.input?.reveal());
                        return await Promise.resolve({ errors: '', exit: 0, output: said });
                    },
                },
            },
        },
        { find: async (_context, name) => await Promise.resolve(name), run },
    );
    return { reached, words };
}

async function refusal(work: () => Promise<unknown>): Promise<string> {
    try {
        await work();
        return '';
    } catch (error) {
        return held(error)?.message ?? 'no failure of Spwn';
    }
}

describe('given', () => {
    test.each(['dev', thisMac])(
        'a command of %s reads its input whole, and no word of it holds any',
        async (name) => {
            // Given - a machine that hands a command its input
            const { reached, words } = laid('hands');

            // When - a command that repeats its input is run with one
            const ran = await reached.run(context, name, ['cat'], input);

            // Then - it read every byte and nothing more, and its words are a program's alone
            expect([ran.exit, ran.output]).toStrictEqual([0, planted]);
            expect(words.join(' ')).not.toContain('orchid');
            expect(words.at(-1)).toBe('cat');
        },
    );

    test('a guest whose agent drops the input is refused by its cause, and the command never runs', async () => {
        // Given - a guest whose agent hands no input, and a command that would say it ran
        const { reached, words } = laid('drops');

        // When - it is run with one
        const told = await refusal(async () => await reached.run(context, 'dev', saying, input));
        const without = await reached.run(context, 'dev', saying);

        // Then - refused, asked once, never again with the input in a word; a command of no input still runs
        expect(told).toBe(`${noInput.code}: dev`);
        expect(words.filter((word) => word === 'echo ran')).toHaveLength(2);
        expect(words.join(' ')).not.toContain('orchid');
        expect(without.output).toBe('ran\n');
    });

    test('a guest that hands an input without the line that opens it is refused, and the command never runs', async () => {
        // Given - a guest whose agent loses the first line
        const { reached } = laid('cuts');

        // When - it is run with one
        const told = await refusal(async () => await reached.run(context, 'dev', ['cat'], input));

        // Then - refused by its cause, never run on what is left
        expect(told).toBe(`${noInput.code}: dev`);
    });

    test('an exit of the command itself is its own answer, even the one of a guest that took no input', async () => {
        // Given - a command that ends 125 once it is fed
        const { reached } = laid('hands');

        // Then - it is answered as it ended
        const ran = await reached.run(context, 'dev', ['sh', '-c', 'exit 125'], input);
        expect(ran.exit).toBe(125);
    });

    test.each(['dev', thisMac])(
        'an input past its bound is refused before %s runs',
        async (name) => {
            // Given - an input one byte past it
            const { reached, words } = laid('hands');
            const long = hold('', new Uint8Array(mostInput + 1));

            // When - it is run
            const told = await refusal(async () => await reached.run(context, name, ['cat'], long));

            // Then - refused, and nothing was asked of the machine
            expect(told).toBe(
                `${noInput.code}: ${name}: past the 262144 bytes a command is handed`,
            );
            expect(words).toStrictEqual([]);
        },
    );
});
