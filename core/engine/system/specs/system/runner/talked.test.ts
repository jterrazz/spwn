import { background } from '../../../../../kernel/confirmation/context.ts';
import { realKernel } from '../../../composition.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import { Runner } from '../../../internal/application/runner.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';

const program = '/bin/sh';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function nothing(): Promise<undefined> {
    await Promise.resolve();
    return undefined;
}

// value: a kernel whose one program is found and echoes each line it reads back on its output, upper-cased, until its
// input ends, then exits 0: the real kernel's own verbs, but a start whose streams are answered in turn, so no process
// runs. What was written to it and whether its input was ended are kept.
function echoing(): {
    readonly ended: () => boolean;
    readonly kernel: Kernel;
    readonly written: string[];
} {
    const base = realKernel(ending);
    const written: string[] = [];
    const lines: Uint8Array[] = [];
    const state = { closed: false, woken: Promise.withResolvers<undefined>() };
    const exited = Promise.withResolvers<{ readonly code: number }>();
    const woken = (): void => {
        state.woken.resolve(undefined);
    };
    const output = async (): Promise<Uint8Array | undefined> => {
        for (;;) {
            const line = lines.shift();
            if (line !== undefined) {
                return line;
            }
            if (state.closed) {
                exited.resolve({ code: 0 });
                return undefined;
            }
            await state.woken.promise;
            state.woken = Promise.withResolvers<undefined>();
        }
    };
    const kernel: Kernel = {
        ...base,
        boot: {
            ...base.boot,
            stat: async () =>
                await Promise.resolve({
                    value: {
                        born: 0n,
                        dev: 0n,
                        ino: 0n,
                        kind: 'file',
                        mode: 0o755,
                        mtime: 0,
                        nlink: 1,
                        rdev: 0n,
                        size: 0,
                        uid: 0,
                    } as const,
                }),
        },
        spawn: async () =>
            await Promise.resolve({
                value: {
                    close: nothing,
                    end: async () => {
                        state.closed = true;
                        woken();
                        await Promise.resolve();
                    },
                    errors: nothing,
                    exited: exited.promise,
                    output,
                    pid: 4242,
                    write: async (bytes: Uint8Array) => {
                        const text = decoder.decode(bytes);
                        written.push(text);
                        lines.push(encoder.encode(text.toUpperCase()));
                        woken();
                        return await Promise.resolve({ value: bytes.length });
                    },
                },
            }),
    };
    return { ended: () => state.closed, kernel, written };
}

// invariant: a command that talks has its first words written as the program starts, each chunk of its output handed
// to its talk as it is read, and each answer written in turn, its input kept open until the talk answers none; a talk
// that throws ends the input the same way, and the run answers what was said.
describe('talked', () => {
    test('a program is told its first words, then each answer to what it said, until the talk answers none', async () => {
        // Given - a program that echoes each line it reads, upper-cased, and a talk that asks twice then ends
        const { ended, kernel, written } = echoing();
        const heard: string[] = [];
        const answers = [encoder.encode('two\n'), encoder.encode('three\n')];

        // When - it is run talking
        const ran = await new Runner(kernel).run(background(), {
            program,
            talk: {
                first: encoder.encode('one\n'),
                next: (said) => {
                    heard.push(decoder.decode(said));
                    return answers.shift();
                },
            },
        });

        // Then - each answer was written after what it answered, the input ended, and the run kept what was said
        expect([written, heard, ended(), ran.output]).toStrictEqual([
            ['one\n', 'two\n', 'three\n'],
            ['ONE\n', 'TWO\n', 'THREE\n'],
            true,
            'ONE\nTWO\nTHREE\n',
        ]);
    });

    test('a talk that throws ends the program’s input, and the run answers what was said', async () => {
        // Given - a program that echoes, and a talk that throws at the first thing it hears
        const { ended, kernel, written } = echoing();

        // When - it is run talking
        const ran = await new Runner(kernel).run(background(), {
            program,
            talk: {
                first: encoder.encode('one\n'),
                next: () => {
                    throw new Error('the talk broke');
                },
            },
        });

        // Then - the first words alone were written, the input ended, and the run answered
        expect([written, ended(), ran.exit, ran.output]).toStrictEqual([
            ['one\n'],
            true,
            0,
            'ONE\n',
        ]);
    });
});
