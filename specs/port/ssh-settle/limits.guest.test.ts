import { settled } from '@spwn/specs/systems';

import { arranged } from './__setup__/arranged.ts';
import { limitRuns } from './__setup__/limits.ts';

const { oracle } = arranged();
const started = limitRuns(oracle).map((each) => [each.name, each.run()] as const);

// invariant: the handshake's ten seconds, which both ends of the link give and the four runs wait out together.
describe('limits.guest', () => {
    afterEach(settled);

    test.each(started)(
        '%s',
        async (_, running) => {
            // Given - a peer that says nothing, or a door that never speaks, started with the others

            // Then - it is given up at the handshake's limit
            const ran = await running;
            expect(ran.actual).toStrictEqual(ran.expected);
        },
        30_000,
    );
});
