import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Need } from '../../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../../application/fleet/read.ts';
import { needsOf } from '../../../../../outbound/engine/fleet/documents.ts';
import { flat, postGiven } from './drawn.tsx';
import { clock, titled, told } from './titled.ts';

const off: Need = {
    id: 'clock',
    machine: 'mac-mini',
    resolution: { kind: 'place', where: 'System Settings' },
    sentence: 'Turn it on.',
    text: 'clock-synced is off, and its Machinefile expects on',
};

describe('needs', () => {
    test('a need of a check is said by the title of that check', async () => {
        // Given - the Command post, with one need the engine says by a short name
        const page = postGiven({ library: told(titled), needs: told([off]) });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - the title, wherever that sentence is drawn
        const text = flat(result.content.text);
        expect(text).toContain('Mac mini: the clock check fails');
        expect(result.html.text).not.toContain('clock-synced');
    });

    test('every need of the engine is drawn in its order, a place where the owner fixes it standing for a verb', async () => {
        // Given - one need that stops the work and one that does not, as the engine orders them
        const answer = {
            needs: [
                {
                    id: 'silent',
                    machine: 'mac-mini',
                    repair: 'Check that it is on.',
                    says: 'is not answering',
                    tone: 'bad',
                },
                {
                    id: 'os',
                    machine: 'macbook-pro',
                    repair: 'In System Settings › General › Software Update',
                    says: 'macOS 26.2 waits to be installed',
                    tone: 'warn',
                },
            ],
        };
        const page = postGiven({ needs: told(needsOf(answer) ?? []) });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - both, counted, with nothing folded
        expect(flat(result.content.text)).toMatch(
            /Needs you · 2[\s\S]*Mac mini: is not answering[\s\S]*MacBook Pro: macOS 26\.2 waits[\s\S]*In System Settings › General › Software Update/u,
        );
        expect(result.content.text).not.toContain('later');
    });

    test('a sign-in that Spwn can do is offered on its row, the command under it', async () => {
        // Given - a need whose check says the service it signs in to
        const where = 'Sign in on the machine with `gh auth login`.';
        const checks = (servedOf(clock.checks) ?? []).map((one) => ({
            ...one,
            fix: { account: 'gh', verb: 'Sign in' },
        }));
        const page = postGiven({
            health: told([{ ...clock, checks }]),
            needs: told([{ ...off, resolution: { kind: 'place', where } }]),
        });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(button('Sign in…'));
            await visitor.see(content('If that is not enough'));
        });

        // Then - nobody is sent to a terminal first
        expect(flat(result.content.text)).toMatch(/Sign in…[^]*If that is not enough/u);
    });
});
