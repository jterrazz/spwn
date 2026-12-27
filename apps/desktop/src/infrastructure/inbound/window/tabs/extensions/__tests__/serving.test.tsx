import { component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Serving } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { module } from '../../servers/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

// value: the Servers tab over what the engine serves, once `title` is drawn.
async function draw(value: Serving, title: string) {
    const { Tab } = module;
    const fleet: Fleet = {
        ...fixture('unserved'),
        servers: () => (told) => {
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    return await component.render(
        drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
}

describe('serving', () => {
    test('the Servers tab says what is kept running and what the check answered, and no figure nobody measures', async () => {
        // Given - a server whose check does not answer, then one with no check
        const kept: Serving = {
            checked: Date.parse('2026-12-13T09:59:00Z'),
            health: 'it does not answer',
            keeps: { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' },
            server: true,
            tone: 'warn',
        };
        // When - each is drawn
        const [silent, unset] = [
            await draw(kept, 'Server'),
            await draw(
                { ...kept, health: 'no check is set', keeps: UNSERVED, tone: 'off' },
                'Server',
            ),
        ];

        // Then - one card of plain lines, the hour only where a check was asked
        expect(silent.content.text).toMatch(
            /Server\s*Spwn starts it again when it stops by itself\.\s*It does not answer\s*Checked at \d\d:59/u,
        );
        expect(silent.html.text).toMatch(/data-tone="warn"[\s\S]*It does not answer/u);
        expect(unset.content.text).toContain('No check is set');
        expect(unset.content.text).not.toContain('Checked at');
        expect(`${silent.content.text}${unset.content.text}`).not.toMatch(/Uptime|Answers in|—/u);
    });
});
