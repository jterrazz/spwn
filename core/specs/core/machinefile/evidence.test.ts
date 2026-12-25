import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { strict } from '../../../extension/strict.ts';
import { readWire } from '../../../kernel/page/page.ts';
import { brief, read as readWhole } from '../../../machine/overview/contract/overview.ts';
import { library } from '../../../machine/overview/specs/overview/__setup__/library.ts';
import { ask } from '../__setup__/ask.ts';
import { lay } from '../__setup__/laid.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: the verdict of a machine whose checks were all read, none of which differs.
function verdict(says: string) {
    return { differ: 0, says, unread: 0 };
}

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
    const verdicts = [
        strict(short, brief.answers).verdict,
        strict(full, readWhole.answers).verdict,
    ];
    return { commands, rows, running, says, started, verdicts };
}

afterEach(settled);

describe('evidence', () => {
    afterEach(released);

    test('only a check read within the day earns Fine, and a guest stopped on purpose is counted nowhere', async () => {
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

        // invariant: the need of the checks keeps what it reads, behind whoever asked, so the page after says it.
        const empty = await overview(on);
        await Bun.sleep(50);
        const read = await overview(on);
        await ask(on, 'checks', 'run', '--on', 'dev');
        const run = await overview(on);
        now = new Date('2026-12-02T04:00:00Z');
        const stale = await overview(on);
        await Bun.sleep(50);
        const again = await overview(on);

        // Then - nothing is Fine before a check was read, nor a day after; each is once the check was read again
        expect([empty, stale].map((one) => one.verdicts[0])).toStrictEqual([
            verdict('No observations'),
            verdict('1 stale'),
        ]);
        const saved = [read, run, again];
        const fine = verdict('In order');
        expect(saved.map((one) => one.verdicts)).toStrictEqual(saved.map(() => [fine, fine]));
        expect(saved.flatMap((one) => [...one.commands, ...one.started])).toStrictEqual([]);
        const stopped = ['not read while stopped', 'Stopped'];
        expect(saved.map((one) => one.rows)).toStrictEqual(
            saved.map(() => [['nothing needs you', 'Fine'], stopped]),
        );
        expect(saved.map((one) => [one.running, one.says])).toStrictEqual(
            saved.map(() => ['read now', 'All machines · nothing needs you']),
        );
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
