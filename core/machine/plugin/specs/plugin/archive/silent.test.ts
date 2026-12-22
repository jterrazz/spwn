import { settled } from '@spwn/test/double';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { reading, silent } from '../../../internal/application/archive.ts';
import { updating } from '../__setup__/asked.ts';
import { archiveRead, bench, installing, readsTheArchive } from '../__setup__/bench.ts';

// value: what the machine keeps of its silent servers after a refresh at second 5000: what apt said, over what it kept.
function keptOf(said: string, before: string): string {
    const home = mkdtempSync(join(tmpdir(), 'silent-'));
    writeFileSync(join(home, 'said'), said);
    writeFileSync(join(home, 'silent'), before);
    const ran = Bun.spawnSync(['awk', '-v', 'now=5000', silent, 'silent', 'said'], { cwd: home });
    rmSync(home, { force: true, recursive: true });
    return `${ran.stdout.toString()}${ran.stderr.toString()}`;
}

const ubuntu = 'Hit:1 http://archive.ubuntu.com/ubuntu noble InRelease\n';
const dead = [
    'Ign:2 https://me:secret@ppa.example:8443/ubuntu noble InRelease',
    '  Could not connect to ppa.example:8443 (192.0.2.1), connection timed out',
    'Err:2 https://me:secret@ppa.example:8443/ubuntu noble InRelease',
    '  Could not connect to ppa.example:8443 (192.0.2.1), connection timed out',
    '',
].join('\n');

// value: whether each of the two refreshes ran: the one of a plan, then the one that asks a silent server again.
function refreshes(ran: readonly string[]): readonly boolean[] {
    return [archiveRead.update, archiveRead.anew].map((line) => ran.includes(line));
}

// value: what a plan said of a refresh that reached no server, one of them passed over.
async function refusal(output: string): Promise<string> {
    const { dev } = bench();
    readsTheArchive(dev, `/home/me/.cache/spwn-next/apt\n${output}`);
    const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');
    return told[2];
}

// invariant: a server that gave no answer beside others that did is passed over for an hour, so a dead one slows one
// plan and not each.
describe('silent', () => {
    afterEach(settled);

    test.each([
        [
            'a server found silent, by its name alone',
            `${ubuntu}${dead}`,
            '',
            '5000 https ppa.example\n',
        ],
        [
            'the second it was first found silent, while it is passed over',
            `${ubuntu}${dead}`,
            '4000 https ppa.example\n',
            '4000 https ppa.example\n',
        ],
        [
            'a server in trouble',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  503  Down\n`,
            '',
            '5000 http ppa.example\n',
        ],
        ['nothing of a server that answers again', ubuntu, '4000 https ppa.example\n', ''],
        [
            'nothing of a server that refused',
            `${ubuntu}Err:2 http://ppa.example/u noble InRelease\n  404  Not Found\n`,
            '',
            '',
        ],
        [
            'nothing of a server one list of which came',
            `${ubuntu}${dead}Get:3 https://ppa.example/ubuntu jammy InRelease [9 B]\n`,
            '',
            '',
        ],
        ['nothing when no server was reached', dead, '4000 https ppa.example\n', ''],
    ])('a refresh keeps %s', (_, said, before, after) => {
        // Given - what apt said, over what the machine kept
        const kept = keptOf(said, before);

        // Then - it is what the next refresh passes over
        expect(kept).toBe(after);
    });

    test('a plan that reached no server says why by one that was asked, not by one passed over', async () => {
        // Given - the reason apt gives of a server passed over, before the one of a server it asked
        const over =
            'Err:1 http://ppa.example/ubuntu noble InRelease\n  Could not connect to 127.0.0.1:1 (127.0.0.1). - connect (111: Connection refused)\n';
        const down =
            "Err:2 http://archive.ubuntu.com/ubuntu noble InRelease\n  Temporary failure resolving 'archive.ubuntu.com'\n";

        // When - an install is planned
        const told = await refusal(`${over}${down}`);

        // Then - the plan is refused by the second
        expect(told).toBe(
            "plugins.step-failed: tool: apt's archive could not be read as the user: http://archive.ubuntu.com/ubuntu noble InRelease: Temporary failure resolving 'archive.ubuntu.com'",
        );
    });

    test('an update asks a silent server again, and a plan does not', async () => {
        // Given - dev, with tool installed
        const { dev } = bench();
        await dev.command(...installing('tool'));
        const before = dev.ran.length;

        // When - its update is asked
        await dev.command(...updating('tool'));

        // Then - the plan of the install passed over what is silent, and the update did not
        expect([
            refreshes(dev.ran.slice(0, before)),
            refreshes(dev.ran.slice(before)),
        ]).toStrictEqual([
            [true, false],
            [false, true],
        ]);
    });

    test('a home whose path has a space is read where it is', async () => {
        // Given - dev, whose home is so
        const { dev } = bench();
        readsTheArchive(dev, `/home/my name/.cache/spwn-next/apt\n${ubuntu}`);

        // When - the lists are asked for
        const options = await reading(
            background(),
            dev,
            async (lists) => await lists.options(background(), 'tool'),
        );

        // Then - each path is one word given to apt
        expect(options).toContain('Dir::State::Lists=/home/my name/.cache/spwn-next/apt/lists');
    });
});
