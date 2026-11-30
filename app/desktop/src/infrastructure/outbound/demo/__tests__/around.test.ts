import { describe, expect, test } from 'vitest';

import { demoEngine } from '../demo.ts';

describe('around', () => {
    test('allow for the notifications reaches the ask of the shell, and a launch or another ask does not', async () => {
        // Given - the demo launched as the window launches it, Permissions and the Guide read
        let asked = 0;
        const demo = demoEngine('drawn', [], {}, () => {
            asked += 1;
        });
        demo.follow(() => undefined);
        demo.navigate(() => undefined);
        demo.list(() => undefined);
        for (const page of ['around/settings', 'around/guide', 'around/guide/notifications']) {
            demo.read(page, {}, () => undefined);
        }
        const launched = asked;

        // When - Local Network is asked, then Allow is pressed for the notifications
        const allow = {
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
        } as const;
        const other = await demo.act({ ...allow, target: 'Local Network' });
        const afterOther = asked;
        const allowed = await demo.act({ ...allow, target: 'Notifications' });

        // Then - nothing asked at launch nor for Local Network, and Allow asked once, saying macOS asks now
        expect([launched, afterOther, asked]).toStrictEqual([0, 0, 1]);
        expect(other.state).toBe('done');
        expect(allowed).toStrictEqual({
            says: 'macOS asks you now whether Spwn Next may post notifications',
            state: 'done',
        });
    });
});
