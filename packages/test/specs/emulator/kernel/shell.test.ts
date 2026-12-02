import { settled } from '@spwn/test/double';

import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

const encoder = new TextEncoder();

const env = {
    args: [],
    environment: { A: '1' },
    program: '/usr/bin/env',
    session: false,
    streams: 'piped',
} as const;

const loop = 'while IFS= read -r line || [ -n "$line" ]; do printf \'%s\' "$line"; done\n';

// invariant: the emulated kernel runs no shell and no script (PLAN-TS amendment 63): a shell, a file laid in the
// machine and a modelled program started on words, an environment or an input no kernel case hands it exactly are
// refused with a sentence, whatever the size; each probe of the read that refused `b46ee3c1f` is one test here.
describe('shell', () => {
    afterEach(settled);

    test.each(systems)(
        '$name: a shell or a laid script handed an environment that steers a shell is refused',
        async (at) => {
            // Given - a script laid in the machine
            const { kernel, machine } = await grounded(at);
            machine.lay(
                `${at.root}-s`,
                { script: { file: "#!/bin/sh\nprintf '%s' 'a'\nexit 0\n", mode: 0o755 } },
                owner,
            );
            const script = { ...cat, program: `${at.root}-s/script`, session: true };

            // When - a shell on a path to nowhere, the script with shell options and a function, env with an option
            const told = [
                await ending(
                    async () =>
                        await kernel.spawn({
                            ...cat,
                            args: ['-c', 'echo a'],
                            environment: { PATH: '/nowhere' },
                            program: '/bin/sh',
                            session: true,
                        }),
                ),
                await ending(
                    async () =>
                        await kernel.spawn({ ...script, environment: { SHELLOPTS: 'xtrace' } }),
                ),
                await ending(
                    async () =>
                        await kernel.spawn({
                            ...script,
                            environment: { 'BASH_FUNC_printf%%': '() { echo b; }' },
                        }),
                ),
                await ending(
                    async () =>
                        await kernel.spawn({
                            ...env,
                            environment: { A: '1', SHELLOPTS: 'xtrace' },
                        }),
                ),
            ];

            // Then - each is refused, by no branch
            expect(
                told.map((each) => each.startsWith('refused: nobody has proven what a start of')),
            ).toStrictEqual([true, true, true, true]);
            expect(machine.processBranches).toStrictEqual([]);
        },
    );

    test.each(systems)(
        '$name: a word of 200 KB and an environment of 3 MB are refused',
        async (at) => {
            // Given - a machine
            const { kernel } = await grounded(at);

            // When - cat is handed a word of 200 KB, and env a variable of 3 MB
            const told = [
                await ending(
                    async () =>
                        await kernel.spawn({ ...cat, args: ['a'.repeat(200_000)], session: true }),
                ),
                await ending(
                    async () =>
                        await kernel.spawn({ ...env, environment: { A: 'a'.repeat(3_000_000) } }),
                ),
            ];

            // Then - each is refused
            expect(
                told.map((each) =>
                    /^refused: nobody has proven what a start of \S+ with words, an environment, a folder or a session no kernel case hands it/u.test(
                        each,
                    ),
                ),
            ).toStrictEqual([true, true]);
        },
    );

    test.each(systems)(
        '$name: a reader fed a NUL byte or backslashes is refused, the read loop script and cat alike',
        async (at) => {
            // Given - the read loop laid as a script, and a cat in a session
            const { kernel, machine } = await grounded(at);
            machine.lay(
                `${at.root}-s`,
                { reads: { file: `#!/bin/sh\n${loop}exit 0\n`, mode: 0o755 } },
                owner,
            );
            const child = await started(kernel, { ...cat, session: true });

            // When - the script is started, and the cat written a NUL, then backslashes
            const told = [
                await ending(
                    async () =>
                        await kernel.spawn({
                            ...cat,
                            program: `${at.root}-s/reads`,
                            session: true,
                        }),
                ),
                await ending(async () => await child.write(encoder.encode('a\u0000b\n'))),
                await ending(async () => await child.write(encoder.encode('a \\n b\n'))),
            ];

            // Then - each is refused, and the cat still ends with its input
            expect(
                told.map((each) => each.startsWith('refused: nobody has proven what a')),
            ).toStrictEqual([true, true, true]);
            await child.end();
            const exit = await child.exited;
            expect(exit).toStrictEqual({ code: 0 });
        },
    );

    test.each(systems)(
        '$name: a name a shell sets is refused, in a laid script and in the environment',
        async (at) => {
            // Given - a script that says a name the shell sets itself
            const { kernel, machine } = await grounded(at);
            machine.lay(
                `${at.root}-s`,
                {
                    ppid: {
                        file: `#!/bin/sh\nprintf '%s' "\${PPID-unset}"\nexit 0\n`,
                        mode: 0o755,
                    },
                },
                owner,
            );

            // When - the script is started, and env handed the name
            const told = [
                await ending(
                    async () =>
                        await kernel.spawn({ ...cat, program: `${at.root}-s/ppid`, session: true }),
                ),
                await ending(
                    async () => await kernel.spawn({ ...env, environment: { PPID: '1' } }),
                ),
            ];

            // Then - each is refused
            expect(
                told.map((each) => each.startsWith('refused: nobody has proven what a start of')),
            ).toStrictEqual([true, true]);
        },
    );
});
