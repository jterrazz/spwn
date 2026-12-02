import { settled } from '@spwn/specs/systems';

import { arranged } from './__setup__/arranged.ts';
import { doorRuns, openDoor } from './__setup__/door-cases.ts';

const { oracle } = arranged();
const door = await openDoor(oracle);

afterAll(() => {
    door.close();
});

// invariant: the TypeScript door on ssh2, and the Go door beside it, are met by the same peers: each algorithm of the Go
// list alone is seen, each one outside it alone is refused, and both say the same, but for the two findings the table
// names: `chacha20-poly1305@openssh.com` no peer made of ssh2 can offer, and `curve25519-sha256@libssh.org`, which the
// Go door accepts beside the exchange it names and this one refuses.
describe('door.guest', () => {
    afterEach(settled);

    test.each(doorRuns(door, oracle).map((each) => [each.name, each] as const))(
        '%s',
        async (_, each) => {
            // Given - a peer that offers what the case says, to the TypeScript door and to the Go door
            const ran = await each.run();

            // Then - each door gives the verdict the table holds for it
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
