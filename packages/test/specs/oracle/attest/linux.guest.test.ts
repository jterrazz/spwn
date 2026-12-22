import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { attesting } from '../../../double/src/attesting.ts';
import { ubuntu } from '../../../double/src/held-systems.ts';
import { settled } from '../../../double/src/settle.ts';
import { label, opened } from './__setup__/container.ts';
import type { Container } from './__setup__/container.ts';

const answers = resolve(import.meta.dir, '../../../../../.artifacts/attest');
const listed = readFileSync(join(import.meta.dir, '__setup__/ubuntu/cases.txt'), 'utf8');

let container: Container;

// value: a line with each number in it replaced by a mark as wide as the number and the blanks before it.
function shape(line: string): string {
    return line.replaceAll(/ *\d+(?:\.\d+)?/gu, (found) => '#'.repeat(found.length));
}

function containers(): string {
    return Bun.spawnSync(['docker', 'ps', '-aq', '--filter', `label=${label}`])
        .stdout.toString()
        .trim();
}

describe('linux.guest', () => {
    beforeAll(() => {
        container = opened();
    }, 240_000);

    afterAll(() => {
        container.close();
    });

    afterEach(settled);

    test('every case listed for a container agrees with the real programs of Ubuntu', () => {
        // Given - the cases a container can hold, run each in a home of its own
        const done = attesting(packageData(), container.standing(listed), container.host);
        mkdirSync(answers, { recursive: true });
        writeFileSync(join(answers, 'ubuntu-24.04.yaml'), done.rows);

        // Then - nothing was missing, none disagreed, each left its row, and no home is left
        expect(done.missing).toStrictEqual([]);
        expect(done.findings).toStrictEqual([]);
        expect(done.rows.match(/^- case: /gmu)?.length).toBe(listed.trim().split('\n').length);
        expect(container.inside(['sh', '-c', 'ls -d /home/guest/tmp.* | wc -l']).stdout.trim()).toBe(
            '0',
        );
    }, 120_000);

    test('the memory and the load of a real kernel are written as the model writes them', () => {
        // Given - the two files as the kernel says them now, and as the model does
        const model = ubuntu(packageData()).boot({});
        const [memory, load] = ['/proc/meminfo', '/proc/loadavg'].map((file) => ({
            model: model.run(['cat', file]).stdout,
            real: container.inside(['cat', file]).stdout,
        }));
        const heads = (memory?.model ?? '').trimEnd().split('\n').map(shape);

        // Then - the head of the memory has the same names and columns, and the load the same five words
        expect((memory?.real ?? '').split('\n').slice(0, heads.length).map(shape)).toStrictEqual(heads);
        expect([load?.model, load?.real].map((one) => /^(?:\d+\.\d\d ){3}\d+\/\d+ \d+\n$/u.test(one ?? ''))).toStrictEqual([true, true]);
    });

    test('the network and the disks of a real kernel have the columns the model gives them', () => {
        // Given - the two tables, from the kernel and from the model
        const model = ubuntu(packageData()).boot({});
        const counted = (text: string): readonly number[] => [
            ...new Set(text.trimEnd().split('\n').map((line) => line.replace(':', ': ').trim().split(/\s+/u).length)),
        ];
        const [network, disks] = ['/proc/net/dev', '/proc/diskstats'].map((file) => ({
            model: model.run(['cat', file]).stdout,
            real: container.inside(['cat', file]).stdout,
        }));
        const head = (text = ''): string => text.split('\n').slice(0, 2).join('\n');

        // Then - the head of the network is the same text, and each table counts the same columns
        expect(head(network?.real)).toBe(head(network?.model));
        expect(counted(network?.real ?? '')).toStrictEqual(counted(network?.model ?? ''));
        expect(counted(disks?.real ?? '')).toStrictEqual(counted(disks?.model ?? ''));
    });

    test('the disk of the root is said under the same head, in kibibytes, its share rounded up', () => {
        // Given - the real answer of `df`
        const { exit, stdout } = container.inside(['df', '-Pk', '/']);
        const [head = '', line = ''] = stdout.split('\n');
        const [, , used, free, share] = line.split(/\s+/u).map((word) => Number.parseInt(word, 10));
        const model = ubuntu(packageData()).boot({}).run(['df', '-Pk', '/']).stdout.split('\n');

        // Then - the words of the head are the model's, and the share is of what is used and free
        expect([exit, head.split(/\s+/u)]).toStrictEqual([0, (model[0] ?? '').split(/\s+/u)]);
        expect(share).toBe(Math.ceil(((used ?? 0) * 100) / ((used ?? 0) + (free ?? 0))));
    });

    test('a folder its user can not read is said by both, exit 1', () => {
        // Given - a folder closed by its mode, on the real Ubuntu
        const home = container.inside(['mktemp', '-d', '-p', '/home/guest']).stdout.trim();
        container.inside(['sh', '-c', 'mkdir -p kept/closed && chmod 0 kept/closed'], { home });
        const real = container.inside(['du', '-skPx', 'kept'], { home });
        container.inside(['sh', '-c', `chmod 700 kept/closed; rm -rf '${home}'`], { home });

        // Then - its own block is counted, and the refusal is the model's words
        expect(real).toStrictEqual({
            exit: 1,
            stderr: "du: cannot read directory 'kept/closed': Permission denied\n",
            stdout: '8\tkept\n',
        });
    });

    test('a run stopped midway takes its container away', async () => {
        // Given - another run, stopped once its container stands
        const run = Bun.spawn(['bun', join(import.meta.dir, '__setup__/held.ts')], { stdout: 'pipe' });
        const said = await run.stdout.getReader().read();
        const other = Buffer.from(said.value ?? []).toString().trim();
        const before = containers().split('\n').length;
        run.kill('SIGTERM');
        await run.exited;

        // Then - it stood, and only the container of this file is left
        expect([other.startsWith('spwn-real-run-'), before]).toStrictEqual([true, 2]);
        expect(containers().split('\n')).toHaveLength(1);
    }, 60_000);
});
