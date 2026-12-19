import { integration } from '../kernel.specification.ts';
import { grounded, systems } from './__setup__/grounded.ts';

// invariant: the emulated machine holds no enclave and shows no sheet, as the real door on Linux: every act of a key
// answers errSecUnimplemented, and the owner is never there to be asked.
describe('enclave', () => {
    test.each(systems)(
        '$name: every act of a key is unimplemented and nobody is at the sheet',
        async (at) => {
            // Given - a machine whose process loaded the emulated door
            const result = await integration.call(async (machines) => {
                const { door } = await grounded(at, machines);

                // When - a key is made, restored and signed by, and the owner asked
                return [
                    await door.enclave.create(),
                    await door.enclave.public(Uint8Array.of(1, 2, 3)),
                    await door.enclave.sign(Uint8Array.of(1, 2, 3), Uint8Array.of(4)),
                    await door.enclave.ask('let phone in'),
                ];
            });

            // Then - each act answers errSecUnimplemented and the sheet answers that nobody is there
            expect(result.value).toStrictEqual([
                { status: -4 },
                { status: -4 },
                { status: -4 },
                'absent',
            ]);
        },
    );
});
