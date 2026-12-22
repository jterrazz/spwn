import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { strict } from '../../../extension/strict.ts';
import { readWire } from '../../../kernel/page/page.ts';
import { brief, read } from '../../../machine/overview/contract/overview.ts';
import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';
import { ask } from './__setup__/ask.ts';

async function overview(on: Fleet) {
    const before = on.asked.length;
    const short = await ask(on, 'overview', 'brief', '--on', 'dev');
    const commands = on.asked.slice(before).filter(([verb]) => verb === 'exec');
    const full = await ask(on, 'overview', 'read', '--on', 'dev');
    const page = strict(await ask(on, 'pages', 'read', 'machine/overview'), readWire);
    if (page.state !== 'read') {
        throw new Error(page.state);
    }
    const { blocks, says } = page.document;
    const table = blocks.find((block) => block.kind === 'table');
    const tiles = blocks.find((block) => block.kind === 'tiles');
    const running = tiles?.tiles.find((tile) => tile.title === 'Running')?.line;
    const rows = table?.rows.map((row) =>
        row.slice(-2).map((cell) => ('text' in cell ? cell.text : undefined)),
    );
    const started = on.asked.slice(before).filter(([verb]) => verb === 'run');
    const verdicts = [strict(short, brief.answers).verdict, strict(full, read.answers).verdict];
    return { commands, rows, running, says, started, verdicts };
}

afterEach(settled);

describe('evidence', () => {
    afterEach(released);

    test('only current saved checks earn Fine, and a guest stopped on purpose is counted nowhere', async () => {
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

        const empty = await overview(on);
        await ask(on, 'checks', 'run', '--on', 'dev');
        const fresh = await overview(on);
        now = new Date('2026-12-02T04:00:00Z');
        const stale = await overview(on);

        // Then - a live answer alone cannot substitute for a saved observation or renew it
        const seen = [empty, fresh, stale];
        const expected = ['No observations', 'In order', '1 stale'].map((says) => {
            const verdict = { differ: 0, says, unread: 0 };
            return [verdict, verdict];
        });
        expect(seen.map((one) => one.verdicts)).toStrictEqual(expected);
        expect(seen.flatMap((one) => [...one.commands, ...one.started])).toStrictEqual([]);
        const stopped = ['not read while stopped', 'Stopped'];
        expect(seen.map((one) => one.rows)).toStrictEqual([
            [['No observations', 'Not read'], stopped],
            [['nothing needs you', 'Fine'], stopped],
            [['1 stale', 'Not read'], stopped],
        ]);
        expect(seen.map((one) => [one.running, one.says])).toStrictEqual([
            ['1 not read', 'All machines · 1 machine not read'],
            ['read now', 'All machines · nothing needs you'],
            ['1 not read', 'All machines · 1 machine not read'],
        ]);
    });

    test.each([
        ['follows no file', undefined],
        ['follows a file that expects no check', '{}'],
    ])('a machine that %s is never said not read', async (_, text) => {
        // Given - dev runs, and nothing is expected of it
        const on = await fleet(devAndLab, { besides: () => library() });
        if (text !== undefined) {
            lay(join(on.project, 'dev.yaml'), text);
            await ask(on, 'machinefile', 'follow', '--on', 'dev', 'dev.yaml');
        }

        // Then - its answers carry no verdict, and the list, the head and the tile are quiet
        const seen = await overview(on);
        expect(seen.verdicts).toStrictEqual([undefined, undefined]);
        expect(seen.rows).toStrictEqual([
            ['nothing needs you', 'No checks'],
            ['not read while stopped', 'Stopped'],
        ]);
        expect([seen.running, seen.says]).toStrictEqual([
            'read now',
            'All machines · nothing needs you',
        ]);
    });
});
