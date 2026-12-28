import { settled } from '@spwn/test/double';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { planning } from '../../../__tests__/plugin/asked.ts';
import { bench, folder, readsTheArchive } from '../../../__tests__/plugin/bench.ts';
import { answered } from '../../../internal/application/answered.ts';

const ubuntu = 'Hit:9 http://archive.ubuntu.com/ubuntu noble InRelease\n';

// value: recorded of apt 2.8 on Ubuntu 24.04 and 3.2 on 26.04: a source with no Release is asked for its list under each
// form it can have, each one that is not there said as lost.
const missing = 'Err:3 http://ppa.example/plain ./ Packages\n  404  Not Found [IP: 192.0.2.1 80]\n';
const forms = `Ign:1 http://ppa.example/plain ./ InRelease\nIgn:2 http://ppa.example/plain ./ Release\n${missing.repeat(6)}`;
const plain = `${forms}Get:3 http://ppa.example/plain ./ Packages [194 B]\n`;
const absent = `${forms}${missing}E: Failed to fetch http://ppa.example/plain/./Packages  404  Not Found [IP: 192.0.2.1 80]\nE: Some index files failed to download. They have been ignored, or old ones used instead.\n`;

// value: the same of a source whose list is not the one its Release sums.
const wrong =
    'Get:4 http://wrong.example ./ Release [132 B]\nGet:7 http://wrong.example ./ Packages [194 B]\nErr:7 http://wrong.example ./ Packages\n  Hash Sum mismatch\n';

const refused = "plugins.step-failed: tool: apt's archive could not be read as the user: ";

// value: what the machine keeps of when each source last answered, after a refresh that said this at second 5000.
function dated(said: string): string {
    const home = mkdtempSync(join(tmpdir(), 'plain-'));
    writeFileSync(join(home, 'said'), said);
    writeFileSync(join(home, 'seen'), '4000 http://archive.ubuntu.com/ubuntu noble\n');
    const ran = Bun.spawnSync(['awk', '-v', 'now=5000', answered, 'said', 'seen'], { cwd: home });
    rmSync(home, { force: true, recursive: true });
    return `${ran.stdout.toString()}${ran.stderr.toString()}`;
}

// invariant: a source of a folder of packages, with no Release, is read by apt, so it stops no plan; one apt could not
// read does, alone or beside one it read.
describe('plain', () => {
    afterEach(settled);

    test.each([
        ['alone', plain],
        ["beside Ubuntu's", `${plain}${ubuntu}`],
    ])('a source with no Release that offers a bare list is read, %s', async (_, output) => {
        // Given - dev, whose apt read it
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${output}`);

        // When - an install is planned
        const [exit, answer, said] = await dev.command(...planning('tool'));

        // Then - it is planned, and nothing is said of the source
        expect([exit, answer.includes('notices'), said]).toStrictEqual([0, false, '']);
    });

    test.each([
        [
            'has no list under any form',
            100,
            absent,
            'http://ppa.example/plain ./ Packages: 404  Not Found [IP: 192.0.2.1 80]',
        ],
        [
            'has none, beside one that is read',
            100,
            `${ubuntu}${absent}`,
            'http://ppa.example/plain ./ Packages: 404  Not Found [IP: 192.0.2.1 80]',
        ],
        [
            'gave a list that is not its own, beside a plain one that is read',
            100,
            `${plain}${wrong}`,
            'http://wrong.example ./ Packages: Hash Sum mismatch',
        ],
        [
            'gave a list that is not its own, though apt ended well',
            0,
            `${plain}${wrong}`,
            'http://wrong.example ./ Packages: Hash Sum mismatch',
        ],
    ])('a source that %s stops the plan', async (_, ended, output, why) => {
        // Given - dev, whose apt said so
        const { dev } = bench();
        readsTheArchive(dev, `${folder}\n${output}`, ended);

        // When - an install is planned
        const told = await dev.command(...planning('tool'));

        // Then - it is refused by that source, never by the one that was read
        expect(told).toStrictEqual([1, '', `${refused}${why}`]);
    });

    test.each([
        ['a bare list that was read leaves each source its date', `${plain}${ubuntu}`, 5000],
        ['a list no form of which came dates none', `${ubuntu}${forms}`, 4000],
        ['a list got, then refused, dates none', `${ubuntu}${wrong}`, 4000],
    ])('%s', (_, said, at) => {
        // Given - what apt said, over what the machine kept
        const kept = dated(said);

        // Then - Ubuntu's own is dated by it, or keeps the second it had
        expect(kept).toContain(`${String(at)} http://archive.ubuntu.com/ubuntu noble\n`);
    });
});
