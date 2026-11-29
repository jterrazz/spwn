import { describe, expect, test, vi } from 'vitest';

import type { Navigation } from '../../../../application/gateway/engine.ts';
import { replayedEngine, unansweredEngine } from '../replayed.ts';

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

describe('replayed', () => {
    test('lists the Macs of the engine and their machines in the Machines group, each machine under its Mac', async () => {
        // Given - the recorded world of two Macs, one running two machines and the other one
        const engine = await replayedEngine('two-macs');

        // When - its navigation is followed
        const followed = navigated(engine);

        // Then - the group lists each Mac then its machines, the Mac the desktop runs on by that name, each machine with a colour of its own
        await vi.waitFor(() => {
            expect(
                followed
                    .heard()
                    ?.machine[1]?.entries.map((entry) => [entry.label, entry.mark, entry.page]),
            ).toStrictEqual([
                ['This Mac', 'mac', 'machine/mac:macbook-pro'],
                ['api', 'blue', 'machine/vm:macbook-pro/api'],
                ['linux-1', 'purple', 'machine/vm:macbook-pro/linux-1'],
                ['mac-mini', 'mac', 'machine/mac:mac-mini'],
                ['infra', 'teal', 'machine/vm:mac-mini/infra'],
            ]);
        });
        followed.close();
    });

    test('lists no machine while no engine answers, and still the three trees', () => {
        // Given - no engine answering
        const engine = unansweredEngine('/Users/you/engine.sock');

        // When - its navigation is followed
        const followed = navigated(engine);

        // Then - the Machines group is there and empty, and each space opens on Overview then Library
        const heard = followed.heard();
        expect(heard?.machine.map((group) => [group.title, group.entries.length])).toStrictEqual([
            [undefined, 2],
            ['Machines', 0],
            ['Extensions', 6],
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
        ]);
        expect(heard?.os[0]?.entries.map((entry) => entry.page)).toStrictEqual([
            'os/overview',
            'os/library',
        ]);
        followed.close();
    });
});
