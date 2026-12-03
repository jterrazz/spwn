import { integration } from '../kernel.specification.ts';
import { ending, grounded, systems } from './__setup__/grounded.ts';

// invariant: a socket answers only where a kernel case proves it on both kernels: a listen at a mode past the nine
// permission bits, at a name a folder, a link or a pipe holds (a file and a socket are the case's), or at a path past 100 bytes, and a dial of a path under
// a folder whose files the machine does not hold, are refused.
describe('sockets', () => {
    test.each(systems)('$name: a listen no case proves is refused', async (at) => {
        // Given - a machine whose folder holds a pipe named `pipe`
        const result = await integration.call(async (machines) => {
            const { held, kernel } = await grounded(at, machines);

            // When - a socket is listened on at a setuid mode, at the pipe's name, and at a name past 100 bytes
            return [
                await ending(async () => await kernel.listen(held, 'high', 0o4600)),
                await ending(async () => await kernel.listen(held, 'pipe', 0o600)),
                await ending(async () => await kernel.listen(held, 'n'.repeat(100), 0o600)),
            ];
        });

        // Then - each is refused
        expect(
            result.value.every((each) =>
                each.startsWith('refused: nobody has proven what a listen'),
            ),
        ).toBe(true);
    });

    test.each(systems)(
        '$name: a dial where the machine holds no files is refused, never answered absent',
        async (at) => {
            // Given - a machine that holds no files under /var/run
            const result = await integration.call(async (machines) => {
                const { kernel } = await grounded(at, machines);

                // When - a socket there is dialled, and one absent from the machine's folder
                const told = await ending(
                    async () => await kernel.dial('/var/run/spwn-absent.sock'),
                );
                const absent = await kernel.dial(`${at.root}/absent.sock`);
                return { absent: 'errno' in absent ? kernel.named(absent.errno) : absent, told };
            });

            // Then - the first is refused, the second is absent
            expect(result.value.told).toMatch(
                /^refused: nobody has proven what a dial of \/var\/run/u,
            );
            expect(result.value.absent).toBe('ENOENT');
        },
    );
});
