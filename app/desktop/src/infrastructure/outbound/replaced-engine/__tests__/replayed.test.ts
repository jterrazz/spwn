import type { Navigation } from '@spwn/extension';
import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';

import { working } from '../../../../application/gateway/work.ts';
import { replayedEngine, unansweredEngine, unlistedEngine } from '../replayed.ts';

// value: the work the proofs begin in: a work that fails fails the proof that began it.
const work = working((error) => {
    throw error;
});

function navigated(engine: Awaited<ReturnType<typeof replayedEngine>>): {
    close: () => void;
    heard: () => Navigation | undefined;
} {
    let heard: Navigation | undefined;
    const close = engine.navigate((navigation) => {
        heard = navigation;
    });
    return { close, heard: () => heard };
}

// value: the document as the expected file holds it: each entry by its label, its mark and whether it is nested.
// value: An entry's page is left out: it is its space, then its label in small letters, or its Mac and its name.
function documented(navigation: Navigation | undefined): unknown {
    return JSON.parse(
        JSON.stringify(navigation, (key, value: unknown) => (key === 'page' ? undefined : value)),
    );
}

const EXPECTED: unknown = JSON.parse(
    readFileSync(
        new URL('../../../../../specs/navigation/navigation.read.json', import.meta.url),
        'utf8',
    ),
);

describe('replayed', () => {
    test('answers the expected navigation document for the world of two Macs', async () => {
        // Given - the recorded world of two Macs, one running two machines and the other one
        const engine = await replayedEngine('two-macs', work);

        // When - its navigation is followed
        const followed = navigated(engine);

        // Then - it is the document `navigation.read` is expected to give, each machine under its Mac
        await vi.waitFor(() => {
            expect(documented(followed.heard())).toStrictEqual(EXPECTED);
        });
        expect(followed.heard()?.machine[1]?.entries.map((entry) => entry.page)).toStrictEqual([
            'machine/mac:macbook-pro',
            'machine/vm:macbook-pro/api',
            'machine/vm:macbook-pro/linux-1',
            'machine/mac:mac-mini',
            'machine/vm:mac-mini/infra',
        ]);
        followed.close();
    });

    test('says the machines are unread while the engine runs and has not read them, and lists none', async () => {
        // Given - an engine that fits and runs, its machines not read yet
        const engine = await unlistedEngine('two-macs', work);

        // When - its navigation and its line are followed until the engine is said to run
        const followed = navigated(engine);
        const lines: string[] = [];
        const unfollow = engine.follow((line) => {
            lines.push(line.state);
        });
        await vi.waitFor(() => {
            expect(lines.at(-1)).toBe('running');
        });

        // Then - the Machines group is unread with no refusal, and holds no entry
        expect(followed.heard()?.machine[1]).toStrictEqual({
            entries: [],
            title: 'Machines',
            unread: {},
        });
        unfollow();
        followed.close();
    });

    test('lists no machine while no engine answers, and still the three trees', () => {
        // Given - no engine answering
        const engine = unansweredEngine('/Users/you/engine.sock', work);

        // When - its navigation is followed
        const followed = navigated(engine);

        // Then - the Machines group is unread and empty, and the other groups are whole
        const heard = followed.heard();
        expect(
            heard?.machine.map((group) => [group.title, group.entries.length, group.unread]),
        ).toStrictEqual([
            [undefined, 2, undefined],
            ['Machines', 0, {}],
            ['Extensions', 6, undefined],
        ]);
        expect(heard?.agent.map((group) => group.title)).toStrictEqual([
            undefined,
            'Workforce',
            'Extensions',
        ]);
        expect(heard?.os.map((group) => group.title)).toStrictEqual([
            undefined,
            'Work',
            'Knowledge',
            'Extensions',
        ]);
        followed.close();
    });
});
