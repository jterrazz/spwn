import { settled } from '@spwn/emulate';

import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, started } from './__setup__/started.ts';

const encoder = new TextEncoder();

// invariant: a start is answered only where a kernel case proves it on both kernels: a program absent under a folder
// whose files the machine holds; a walk refused by a file on its way (ENOTDIR) or a folder its user may not search
// (EACCES), a start in a folder its user may not search, of a program under a folder the machine does not hold, or
// handed a NUL byte, is refused; so is a write past 64 KiB its program has not read (PLAN-TS amendments 59 and 61).
describe('starts', () => {
    afterEach(settled);

    test.each(systems)(
        '$name: a start in a folder its user may not search is refused',
        async (at) => {
            // Given - a folder at mode 0600
            const { kernel, machine } = await grounded(at);
            machine.lay(`${at.root}-s`, { shut: { folder: {}, mode: 0o600 } }, owner);

            // When - a program is started in it
            const told = await ending(
                async () =>
                    await kernel.spawn({ ...cat, folder: `${at.root}-s/shut`, session: true }),
            );

            // Then - it is refused
            expect(told).toMatch(/^refused: nobody has proven what a start in .*shut/u);
        },
    );

    test.each(systems)(
        '$name: a program absent where the machine holds no files is refused, never answered absent',
        async (at) => {
            // Given - a machine that holds no files under /usr/local/bin
            const { kernel } = await grounded(at);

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

            // Then - the first is refused, the second is absent
            expect(told).toMatch(/^refused: nobody has proven what a start of \/usr\/local\/bin/u);
            expect('errno' in absent ? kernel.named(absent.errno) : absent).toBe('ENOENT');
        },
    );

    test.each(systems)(
        '$name: a walk refused by a file on its way or a folder not searched is refused, never answered',
        async (at) => {
            // Given - a folder at mode 0600 beside the machine's file
            const { kernel, machine } = await grounded(at);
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

            // Then - each is refused, by no branch
            expect(
                told.map(
                    (each) => /its walk refused (?<errno>\w+) answers/u.exec(each)?.groups?.errno,
                ),
            ).toStrictEqual(['ENOTDIR', 'EACCES']);
            expect(machine.processBranches).toStrictEqual([]);
        },
    );

    test.each(systems)('$name: a start handed a NUL byte is refused', async (at) => {
        // Given - a machine
        const { kernel } = await grounded(at);

        // When - cat is handed a NUL in a word, and in a value of its environment
        const told = [
            await ending(
                async () => await kernel.spawn({ ...cat, args: ['a\u0000b'], session: true }),
            ),
            await ending(
                async () =>
                    await kernel.spawn({ ...cat, environment: { A: 'a\u0000b' }, session: true }),
            ),
        ];

        // Then - each is refused
        expect(
            told.every((each) =>
                each.startsWith('refused: nobody has proven what a start handed a NUL'),
            ),
        ).toBe(true);
    });

    test.each(systems)(
        '$name: a write past 64 KiB its program has not read is refused',
        async (at) => {
            // Given - a cat in a session
            const { kernel } = await grounded(at);
            const child = await started(kernel, { ...cat, session: true });

            // When - it is written one byte past 64 KiB at once
            const told = await ending(
                async () => await child.write(encoder.encode('x'.repeat(65_537))),
            );

            // Then - it is refused, and the cat still ends with its input
            expect(told).toMatch(/^refused: nobody has proven what a write past 64 KiB/u);
            await child.end();
            const exit = await child.exited;
            expect(exit).toStrictEqual({ code: 0 });
        },
    );
});
