import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { packageData } from '../../../case/own.ts';
import { attesting } from '../../../double/src/attesting.ts';
import { ubuntu } from '../../../double/src/held-systems.ts';
import type { Computer } from '../../../double/src/machine.ts';
import { settled } from '../../../double/src/settle.ts';
import { volumes } from '../../../double/src/states.ts';
import { label, opened } from './__setup__/container.ts';
import type { Container } from './__setup__/container.ts';
import type { Printed } from './__setup__/docker.ts';

const answers = resolve(import.meta.dir, '../../../../../.artifacts/attest');
const store = resolve(import.meta.dir, '../../../../../store/plugins');
const listed = readFileSync(join(import.meta.dir, '__fixtures__/ubuntu/cases.txt'), 'utf8');

// value: how long the container of this file may take to go, in milliseconds: Docker removes a real one in seconds, and
// a hook with no bound of its own ends at five.
const leaving = 60_000;

let held: Container | undefined;

// value: the one container of this file, opened by the first test that asks for it.
function here(): Container {
    held ??= opened();
    return held;
}

// value: three averages, the tasks that run among all, and the last process.
const loads = /^(?:\d+\.\d\d ){3}\d+\/\d+ \d+\n$/u;

// value: how many words the lines of a table hold, each count once.
function columns(text = ''): readonly number[] {
    const lines = text.trimEnd().split('\n');
    return [...new Set(lines.map((line) => line.replace(':', ': ').trim().split(/\s+/u).length))];
}

// value: the two lines a table of the kernel opens with.
function head(text = ''): string {
    return text.split('\n').slice(0, 2).join('\n');
}

// value: a line with each number in it replaced by a mark as wide as the number and the blanks before it.
function shape(line: string): string {
    return line.replaceAll(/ *\d+(?:\.\d+)?/gu, (found) => '#'.repeat(found.length));
}

// value: what a model answers, without the word that says whether a case attested it.
function answered(model: Computer, argv: readonly string[]): Printed {
    const { exit, stderr, stdout } = model.run(argv);
    return { exit, stderr, stdout };
}

// value: the kibibytes a kernel gives a name of its memory, in bytes.
function bytes(text: string, name: string): number {
    return Number(new RegExp(`^${name}: +(\\d+) kB$`, 'mu').exec(text)?.[1] ?? 0) * 1024;
}

function containers(): string {
    return Bun.spawnSync(['docker', 'ps', '-aq', '--filter', `label=${label}`])
        .stdout.toString()
        .trim();
}

describe('linux.guest', () => {
    afterEach(settled);

    afterAll(() => {
        held?.close();
    }, leaving);

    test('every case listed for a container agrees with the real programs of Ubuntu', () => {
        // Given - the cases a container can hold, run each in a home of its own
        const done = attesting(packageData(), here().standing(listed), here().host);
        mkdirSync(answers, { recursive: true });
        writeFileSync(join(answers, 'ubuntu-24.04.yaml'), done.rows);

        // Then - nothing was missing, none disagreed, each left its row, and no home is left
        expect(done.missing).toStrictEqual([]);
        expect(done.findings).toStrictEqual([]);
        expect(done.rows.match(/^- case: /gmu)?.length).toBe(listed.trim().split('\n').length);
        expect(here().inside(['sh', '-c', 'ls -d /home/guest/tmp.* | wc -l']).stdout.trim()).toBe(
            '0',
        );
    }, 300_000);

    test('the memory and the load of a real kernel are written as the model writes them', () => {
        // Given - the two files as the kernel says them now, and as the model does
        const model = ubuntu(packageData()).boot({});
        const [memory, load] = ['/proc/meminfo', '/proc/loadavg'].map((file) => ({
            model: model.run(['cat', file]).stdout,
            real: here().inside(['cat', file]).stdout,
        }));
        const heads = (memory?.model ?? '').trimEnd().split('\n').map(shape);

        // Then - the head of the memory has the same names and columns, and the load the same five words
        const real = (memory?.real ?? '').split('\n').slice(0, heads.length);
        expect(real.map(shape)).toStrictEqual(heads);
        expect(load?.model).toMatch(loads);
        expect(load?.real).toMatch(loads);
    });

    test('the memory and the load a real kernel says are those of the model, digit for digit, once it has them', () => {
        // Given - what the kernel says now, and a model on a machine of that memory and that load
        const [memory = '', load = ''] = ['/proc/meminfo', '/proc/loadavg'].map(
            (file) => here().inside(['cat', file]).stdout,
        );
        const averages = load.split(' ').slice(0, 3);
        const [one = 0, five = 0, fifteen = 0] = averages.map(Number);
        const model = ubuntu(packageData()).boot({});
        model.state.hardware = {
            ...model.state.hardware,
            load: [one, five, fifteen],
            memory: { available: bytes(memory, 'MemAvailable'), total: bytes(memory, 'MemTotal') },
        };

        // Then - its lines of the memory a meter reads are the kernel's, and so are its three averages
        const lines = model.run(['cat', '/proc/meminfo']).stdout.split('\n');
        const read = [lines[0] ?? '', lines[2] ?? ''];
        expect(read.every((line) => /^Mem(?:Total|Available): +[1-9]/u.test(line))).toBe(true);
        expect(memory.split('\n').filter((line) => read.includes(line))).toStrictEqual(read);
        const said = model.run(['cat', '/proc/loadavg']).stdout;
        expect(said.split(' ').slice(0, 3)).toStrictEqual(averages);
    });

    test('the network and the disks of a real kernel have the columns the model gives them', () => {
        // Given - the two tables, from the kernel and from the model
        const model = ubuntu(packageData()).boot({});
        const [network, disks] = ['/proc/net/dev', '/proc/diskstats'].map((file) => ({
            model: model.run(['cat', file]).stdout,
            real: here().inside(['cat', file]).stdout,
        }));

        // Then - the head of the network is the same text, and each table counts the same columns
        expect(head(network?.real)).toBe(head(network?.model));
        expect(columns(network?.real)).toStrictEqual(columns(network?.model));
        expect(columns(disks?.real)).toStrictEqual(columns(disks?.model));
    });

    test('the disk of the root is said as the model says it, to the byte, once the model has its numbers', () => {
        // Given - the real answer of `df`, and a model on a disk of that device, size, use and room
        const real = here().inside(['df', '-Pk', '/']);
        const [device = '', ...words] = (real.stdout.split('\n')[1] ?? '').split(/\s+/u);
        const [size = 0, used = 0, free = 0] = words.map((word) => Number(word) * 1024);
        const model = ubuntu(packageData()).boot({});
        model.state.hardware = { ...model.state.hardware, root: { size, used } };
        model.state.write(volumes, { ...volumes.initial(), root: { device, free } });

        // Then - both print the same head, the same columns and the same share
        expect(real.exit).toBe(0);
        expect(answered(model, ['df', '-Pk', '/'])).toStrictEqual(real);
    });

    test('several real listeners are aligned as the model aligns them, whatever their order', () => {
        // Given - the three listeners `addresses.test.ts` asks the model for, on the real Ubuntu
        const serve = [
            { listening: { ADDRESS: '127.0.0.1', PORT: '80' } },
            { listening: { ADDRESS: '::1', PORT: '80' } },
            { listening: { ADDRESS: '::', PORT: '65000' } },
        ];
        const home = here().host.home({ env: [], files: {}, serve });
        const lines = home.ask('ss', ['-Hltn'], '').stdout.trimEnd().split('\n');
        home.remove();

        // Then - each address is pushed right and each port left, to the widest of its column
        expect(lines.toSorted()).toStrictEqual([
            'LISTEN 0      4096           *:65000       *:*',
            'LISTEN 0      4096       [::1]:80       [::]:*',
            'LISTEN 0      4096   127.0.0.1:80    0.0.0.0:*',
        ]);
    });

    test('a folder its user can not read is said by both, exit 1, and nothing in it is counted', () => {
        // Given - a folder closed by its mode that holds a folder and a file, on the real Ubuntu and in the model
        const home = here().inside(['mktemp', '-d', '-p', '/home/guest']).stdout.trim();
        const lays =
            'mkdir -p kept/closed/inner; echo x > kept/closed/inner/file; chmod 0 kept/closed';
        here().inside(['sh', '-c', lays], { home });
        const model = ubuntu(packageData()).boot({ 'kept/closed/inner/file': 'x\n' });
        model.state.modes[`${model.state.home}/kept/closed`] = 0;

        // When - each is asked for the folder above it, and for the folder itself
        const asked = ['kept', 'kept/closed'].map((path) => ['du', '-skPx', path]);
        const real = asked.map((words) => here().inside(words, { home }));
        here().inside(['sh', '-c', `chmod 700 kept/closed; rm -rf '${home}'`], { home });
        const said = asked.map((words) => answered(model, words));

        // Then - its own block is counted and what it holds is not, and each says the same refusal
        const stderr = "du: cannot read directory 'kept/closed': Permission denied\n";
        expect(real).toStrictEqual([
            { exit: 1, stderr, stdout: '8\tkept\n' },
            { exit: 1, stderr, stdout: '4\tkept/closed\n' },
        ]);
        expect(said).toStrictEqual(real);
    });

    test('the commands bat and fd bring are on Ubuntu, in a login shell and in a plain one', () => {
        // Given - the two plugins of the store, and the packages of apt they name
        const provided = ['bat', 'fd'].map((name) => {
            const text = readFileSync(join(store, `${name}.yaml`), 'utf8');
            return /^provides:\n +- (?<command>\w+)\n/mu.exec(text)?.groups?.command ?? '';
        });

        // When - each command, and the name a person knows it by, is looked for as the ordinary user
        const found = [
            ['bash', '-lc'],
            ['sh', '-c'],
        ].map((shell) =>
            [...provided, 'bat', 'fd'].map((name) => {
                const { stdout } = here().inside([...shell, `command -v ${name}`]);
                return stdout.trim();
            }),
        );

        // Then - Debian's own names are there, and only them
        const there = ['/usr/bin/batcat', '/usr/bin/fdfind', '', ''];
        expect(provided).toStrictEqual(['batcat', 'fdfind']);
        expect(found).toStrictEqual([there, there]);
    });

    test('a run killed midway takes its container away', async () => {
        // Given - another run, killed outright once its container stands
        const run = Bun.spawn(['bun', join(import.meta.dir, '__setup__/held.ts')], {
            stdout: 'pipe',
        });
        const said = await run.stdout.getReader().read();
        const other = Buffer.from(said.value ?? [])
            .toString()
            .trim();
        const before = containers().split('\n').length;
        run.kill('SIGKILL');
        await run.exited;
        for (let tries = 0; tries < 50 && containers().includes('\n'); tries += 1) {
            await Bun.sleep(100);
        }

        // Then - it stood, and only the container of this file is left
        expect([other.startsWith('spwn-real-run-'), before]).toStrictEqual([true, 2]);
        expect(containers().split('\n')).toHaveLength(1);
    }, 60_000);
});
