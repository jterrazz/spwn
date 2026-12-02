import { Anchor } from '../__setup__/fake.ts';
import { anchorSuite } from '../__setup__/gatewaytest.ts';
import type { Opened } from '../__setup__/gatewaytest.ts';

const open: Opened = () => {
    const anchor = new Anchor();
    return [
        anchor,
        () => {
            anchor.locked = true;
        },
    ];
};

describe('anchor', () => {
    test('testTheAnchorHeldInTheProcessPassesTheSuite', async () => {
        // Given - the anchor held in the process, and every case of the suite
        const cases = Object.entries(anchorSuite);

        // When - each case runs on an anchor of its own
        const seen = await Promise.all(
            cases.map(async ([name, one]) => [name, await one.run(open)] as const),
        );

        // Then - each saw what the suite wants
        expect(seen.map(([name, one]) => [name, one])).toStrictEqual(
            cases.map(([name, one], at) => [name, one.wants(seen[at]?.[1] ?? [])]),
        );
    });
});
