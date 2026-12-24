import { settled } from '@spwn/test/double';

import { arranged } from './__setup__/arranged.ts';
import { doorRuns, openDoor } from './__setup__/door-cases.ts';

const { tsKey } = arranged();
const door = await openDoor(tsKey);

afterAll(() => {
    door.close();
});

// invariant: the TypeScript door on ssh2 is met by peers that each offer one list: each algorithm of the Go link's list
// alone is seen, each one outside it alone is refused, and the door gives the verdict the table held for it while the
// Go door was asked beside it: `chacha20-poly1305@openssh.com` no peer made of ssh2 can offer, and
// `curve25519-sha256@libssh.org`, which the Go door accepted beside the exchange it names, this one refuses.
describe('door.guest', () => {
    afterEach(settled);

    test.each(doorRuns(door).map((each) => [each.name, each] as const))(
        '%s',
        async (_, each) => {
            // Given - a peer that offers what the case says, to the TypeScript door
            const ran = await each.run();

            // Then - the door gives the verdict the table holds for it
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
