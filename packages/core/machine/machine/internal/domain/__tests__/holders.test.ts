import { cramped, spared } from '../holders.ts';
import type { Holder } from '../holders.ts';

const giga = 1024;

const of = (name: string, size?: number): Holder => ({
    id: name,
    name,
    size: size === undefined ? undefined : size * giga,
});

describe('holders', () => {
    test.each([
        ['a Mac of 24 GB beside a server of 32 GB, on 64 GB', 64, 24, [of('dev', 32)]],
        ['the last gigabyte beside it', 64, 32, [of('dev', 32)]],
        ['a machine alone, as big as the Mac', 16, 16, []],
        ['a machine beside one whose size is not read', 16, 16, [of('dev')]],
        ['a machine whose own size is not read', 16, undefined, [of('dev', 16)]],
        ['a machine on a Mac whose memory is not read', undefined, 16, [of('dev', 16)]],
    ])('%s has room', (_name, memory, size, holders) => {
        // Given - that machine and those that hold the room
        const wanted = of('web', size);

        // Then - nothing refuses it
        expect(
            cramped(memory === undefined ? undefined : memory * giga, wanted, holders, 0),
        ).toBeUndefined();
    });

    test('a machine without room is refused with what it needs, what is free, and who holds the rest', () => {
        // Given - a Mac of 64 GB with two machines that run
        const holders = [of('mac', 8), of('dev', 32)];

        // When - two machines ask more than what is free
        const over = cramped(64 * giga, of('web', 20.01), holders, spared);
        const none = cramped(40 * giga, of('web', 8), holders, 0);

        // Then - the biggest holder is named first, and no size is rounded into a room it has not
        expect([over?.message, none?.message]).toStrictEqual([
            'machine.no-memory: web: needs 20.1 GB, 20 GB are free beside the 4 GB kept for the Mac; dev holds 32 GB, mac holds 8 GB',
            'machine.no-memory: web: needs 8 GB, 0 GB are free; dev holds 32 GB, mac holds 8 GB',
        ]);
    });
});
