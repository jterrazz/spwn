import { integration } from '../kernel.specification.ts';
import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

const encoder = new TextEncoder();

// invariant: a start is answered only where a kernel case proves it on both kernels: a program absent under a folder
// whose files the machine holds; a walk refused by a file on its way (ENOTDIR) or a folder its user may not search
// (EACCES), a start in a folder its user may not search, of a program under a folder the machine does not hold, or on
// words no case hands, is refused; so is a write of more than the input a case hands (PLAN-TS amendments 59, 61, 63).
describe('starts', () => {
    test.each(systems)(
        '$name: a start in a folder its user may not search is refused',
        async (at) => {
            // Given - a folder at mode 0600
            const result = await integration.call(async (machines) => {
                const { kernel, machine } = await grounded(at, machines);
                machine.lay(`${at.root}-s`, { shut: { folder: {}, mode: 0o600 } }, owner);

                // When - `pwd -P` is started in it, as a case starts it in a folder
                return await ending(
                    async () =>
                        await kernel.spawn({
                            args: ['-P'],
                            environment: {},
                            folder: `${at.root}-s/shut`,
                            program: '/bin/pwd',
                            session: false,
                            streams: 'piped',
                        }),
                );
            });

            // Then - it is refused
            expect(result.value).toMatch(/^refused: nobody has proven what a start in .*shut/u);
        },
    );

    test.each(systems)(
        '$name: a program started in a session no kernel case starts it in is refused',
        async (at) => {
            // Given - a machine of the system
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);
                const pwd = {
                    args: ['-P'],
                    environment: {},
                    folder: at.root,
                    program: '/bin/pwd',
                    streams: 'piped',
                } as const;
                const env = {
                    args: [],
                    environment: { A: '1' },
                    program: '/usr/bin/env',
                    streams: 'piped',
                } as const;

                // When - `pwd -P` and `env` are started in a session of their own, and `pwd -P` outside one
                return [
                    await ending(async () => await kernel.spawn({ ...pwd, session: true })),
                    await ending(async () => await kernel.spawn({ ...env, session: true })),
                    await ending(async () => await kernel.spawn({ ...pwd, session: false })),
                ];
            });

            // Then - the first two are refused on a session no case hands, the third is started
            expect(
                result.value.map((each) =>
                    each.startsWith('refused: nobody has proven what a start of') &&
                    each.includes('or a session no kernel case hands it')
                        ? 'refused'
                        : each,
                ),
            ).toStrictEqual(['refused', 'refused', 'answered']);
        },
    );

    test.each(systems)(
        '$name: a program absent where the machine holds no files is refused, never answered absent',
        async (at) => {
            // Given - a machine that holds no files under /usr/local/bin
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);

                // When - a program there is started, and one absent from the machine's own folder
                const told = await ending(
                    async () =>
                        await kernel.spawn({
                            ...cat,
                            program: '/usr/local/bin/spwn-absent',
                            session: true,
                        }),
                );
                const absent = await kernel.spawn({
                    ...cat,
                    program: `${at.root}/absent`,
                    session: true,
                });
                return { absent: 'errno' in absent ? kernel.named(absent.errno) : absent, told };
            });

            // Then - the first is refused, the second is absent
            expect(result.value.told).toMatch(
                /^refused: nobody has proven what a start of \/usr\/local\/bin/u,
            );
            expect(result.value.absent).toBe('ENOENT');
        },
    );

    test.each(systems)(
        '$name: a walk refused by a file on its way or a folder not searched is refused, never answered',
        async (at) => {
            // Given - a folder at mode 0600 beside the machine's file
            const result = await integration.call(async (machines) => {
                const { kernel, machine } = await grounded(at, machines);
                machine.lay(`${at.root}-s`, { shut: { folder: {}, mode: 0o600 } }, owner);

                // When - a program under the file, and one in the folder, are started
                const told = [
                    await ending(
                        async () =>
                            await kernel.spawn({
                                ...cat,
                                program: `${at.root}/file/program`,
                                session: true,
                            }),
                    ),
                    await ending(
                        async () =>
                            await kernel.spawn({
                                ...cat,
                                program: `${at.root}-s/shut/program`,
                                session: true,
                            }),
                    ),
                ];
                return { branches: machine.processBranches, told };
            });

            // Then - each is refused, by no branch
            expect(
                result.value.told.map((each) =>
                    /^refused: nobody has proven what a start of .*program, which the machine has no double of/u.test(
                        each,
                    ),
                ),
            ).toStrictEqual([true, true]);
            expect(result.value.branches).toStrictEqual([]);
        },
    );

    test.each(systems)(
        '$name: a write past the input a case hands its program is refused',
        async (at) => {
            // Given - a cat in a session
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);
                const child = await started(kernel, { ...cat, session: true });

                // When - it is written one byte past 64 KiB at once
                const told = await ending(
                    async () => await child.write(encoder.encode('x'.repeat(65_537))),
                );
                await child.end();
                const exit = await child.exited;
                return { exit, told };
            });

            // Then - it is refused, and the cat still ends with its input
            expect(result.value.told).toMatch(
                /^refused: nobody has proven what a write of an input no kernel case/u,
            );
            expect(result.value.exit).toStrictEqual({ code: 0 });
        },
    );
});
