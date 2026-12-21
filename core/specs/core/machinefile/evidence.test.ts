import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { strict } from '../../../extension/strict.ts';
import { brief, read } from '../../../machine/overview/contract/overview.ts';
import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

async function ask(on: Fleet, ...words: string[]) {
    const [exit, out, error] = await on.run(...words);
    if (exit !== 0) {
        throw new Error(error);
    }
    return out;
}

async function overview(on: Fleet, says: string, badge: string) {
    const before = on.asked.length;
    const short = await ask(on, 'overview', 'brief', '--on', 'dev');
    expect(on.asked.slice(before).filter(([verb]) => verb === 'exec')).toStrictEqual([]);
    const full = await ask(on, 'overview', 'read', '--on', 'dev');
    const page = await ask(on, 'pages', 'read', 'machine/overview');
    const verdict = { differ: 0, says, unread: 0 };
    expect([
        strict(short, brief.answers).verdict,
        strict(full, read.answers).verdict,
    ]).toStrictEqual([verdict, verdict]);
    expect(page).toContain(`"kind":"badge","text":"${badge}"`);
    expect(page.includes('"text":"Fine"')).toBe(badge === 'Fine');
    expect(page).toContain(badge === 'Fine' ? '"line":"1 not read"' : '"line":"2 not read"');
    const unread = badge === 'Fine' ? '1 machine not read' : '2 machines not read';
    expect(page).toContain(`"says":"All machines · ${unread}"`);
    if (badge !== 'Fine') {
        expect(page).toContain(`"text":"${says}"`);
    }
    expect(page).toContain('"text":"not read while stopped"');
    const started = on.asked.slice(before).filter(([verb]) => verb === 'run');
    expect(started).toStrictEqual([]);
}

describe('evidence', () => {
    afterEach(settled);
    afterEach(released);

    test('only current saved checks earn Fine and the stopped guest stays unread', async () => {
        // Given - dev answers its check, and lab is stopped
        let now = new Date('2026-12-01T04:00:00Z');
        const on = await fleet(devAndLab, {
            besides: () => library(),
            guests: {
                answers: (_name, words) =>
                    words.join(' ') === 'csrutil status'
                        ? {
                              exit: 0,
                              errors: '',
                              output: 'System Integrity Protection status: enabled.',
                          }
                        : undefined,
            },
            world: { clock: { now: () => now } },
        });
        lay(join(on.project, 'dev.yaml'), "checks:\n    sip: 'on'\n");
        await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');

        // Then - a live answer alone cannot substitute for a saved observation or renew it
        await overview(on, 'No observations', 'Not read');
        await ask(on, 'checks', 'run', '--on', 'dev');
        await overview(on, 'In order', 'Fine');
        now = new Date('2026-12-02T04:00:00Z');
        await overview(on, '1 stale', 'Not read');
    });
});
