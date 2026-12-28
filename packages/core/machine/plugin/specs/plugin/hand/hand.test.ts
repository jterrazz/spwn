import { settled } from '@spwn/test/double';

import { holding, plannedByKey } from '../../../__tests__/plugin/keyed.ts';
import type { System } from '../../../__tests__/plugin/world.adapter.ts';

// value: a tool apt, Homebrew, Bun and uv can each install.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        bun: tool\n        uv: tool\n";

// value: the managers a step of the tool may name, by the words its sentence names them with.
const managers: readonly string[] = ['with apt', 'with uv', 'with bun', 'formula'];

type Row = {
    readonly os: System;
    readonly holds: readonly string[];
    readonly prefer: string;
    readonly by: string;
};

describe('hand', () => {
    afterEach(settled);

    // invariant: an item no record holds that the system's manager already holds, installed by hand by apt or
    // Homebrew, is held by that manager as a recorded one is: a `managers.prefer` of a manager present never installs a second
    // copy beside it; with the system's manager holding nothing, the preferred one installs it (decided question 8: a
    // preference never reinstalls a machine).
    test.each<readonly [string, Row]>([
        [
            'an Ubuntu where apt holds it',
            { by: 'with apt', holds: ['uv', 'apt:tool'], os: 'linux', prefer: '["uv"]' },
        ],
        [
            'an Ubuntu where apt holds nothing',
            { by: 'with uv', holds: ['uv'], os: 'linux', prefer: '["uv"]' },
        ],
        [
            'a Mac where Homebrew holds the formula',
            {
                by: 'formula',
                holds: ['brew', 'bun', 'formula:tool'],
                os: 'bare macos',
                prefer: '["bun"]',
            },
        ],
        [
            'a Mac where Homebrew holds nothing',
            { by: 'with bun', holds: ['brew', 'bun'], os: 'bare macos', prefer: '["bun"]' },
        ],
    ])('on %s by hand, a file that prefers another', async (_on, row) => {
        // Given - a machine where the manager preferred is present, and the system's manager holds the tool or not
        const dev = holding(row.os, { '@fleet/tool': tool }, row.holds);

        // When - a file that prefers that manager is planned
        const said = await plannedByKey(dev, { managers: `{"prefer":${row.prefer}}` });

        // Then - the tool's steps are by the manager that holds it, else by the one preferred, never both
        const steps =
            typeof said === 'string' ? [said] : said.filter((one) => one.includes('@fleet/tool'));
        expect(steps.map((one) => managers.filter((word) => one.includes(word)))).toStrictEqual([
            [row.by],
        ]);
    });
});
