import { chmodSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, inTree, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { cloned, digestOf, doesOf, openedOver, said, started } from './__setup__/fleet.ts';
import type { Said } from './__setup__/fleet.ts';

function size(count: number): Buffer {
    return Buffer.from([0, 0, 0, count]);
}

// value: a public key as `ssh-keygen` writes it, its body made of the byte given.
function publicKey(byte: number): string {
    const kind = 'ssh-ed25519';
    const body = [size(kind.length), Buffer.from(kind), size(32), Buffer.alloc(32, byte)];
    return `${kind} ${Buffer.concat(body).toString('base64')} owner@mac`;
}

// value: the emulated guest given a home of its own on this computer, whose shell is the real one: what a setting runs
// there runs whole, with that home as its HOME and nothing else of this computer named.
function realHome(place: Place): string {
    const home = homed();
    chmodSync(home, 0o755);
    const programs = join(place.machines, 'programs');
    for (const name of ['mkdir', 'git']) {
        rmSync(join(programs, name));
    }
    writeFileSync(
        join(programs, 'sh'),
        `exec /usr/bin/env -i HOME='${home}' PATH=/usr/bin:/bin /bin/sh "$@"\n`,
        { mode: 0o700 },
    );
    return home;
}

// value: a shared source `own` that holds a Machinefile for each name given, of the settings given.
function sharing(
    place: Place,
    files: Readonly<Record<string, Readonly<Record<string, string>>>>,
): void {
    const from = join(homed(), 'from');
    mkdirSync(join(from, 'machinefiles'), { recursive: true });
    for (const [name, settings] of Object.entries(files)) {
        writeFileSync(
            join(from, 'machinefiles', `${name}.yaml`),
            `kind: machinefile\nsummary: A machine of the proof.\nsettings: ${JSON.stringify(settings)}\n`,
        );
    }
    const added = said(place, ['sources', 'add', 'own', '--clone', cloned(homed(), from)]);
    if (added.exit !== 0) {
        throw new Error(added.stderr);
    }
}

const file = '.ssh/authorized_keys';
const [one, two] = [publicKey(1), publicKey(2)];
// value: a private key's words where a public key's body belongs.
const body = 'b3BlbnNzaC1rZXktdjEAAAAA';
const secret = ['ssh-ed25519 -----BEGIN OPENSSH PRIVATE', ` KEY-----${body}`].join('');

const applied = (place: Place, name: string, ...more: readonly string[]): readonly [Said, Said] => {
    const on = ['--on', 'dev', `@own/${name}`];
    const planned = said(place, ['machinefile', 'plan', ...on, '--json']);
    const seen = ['--seen', digestOf(planned.stdout), '--yes'];
    return [planned, said(place, ['machinefile', 'apply', ...on, ...seen, ...more])];
};

// value: the engine opened as the app opens it, with a guest whose home is real, and the act on it.
async function over(act: (place: Place, home: string) => void): Promise<void> {
    const { engine, place } = await openedOver('linux');
    try {
        const home = realHome(place);
        sharing(place, {
            bad: { 'authorized-key': secret },
            first: { 'authorized-key': one, timezone: 'utc' },
            next: { 'authorized-key': two, timezone: 'europe/paris' },
        });
        const began = await started(place);
        expect(began).toStrictEqual([true, true]);
        act(place, home);
    } finally {
        await engine.stdin.end();
        await endedWithin(engine);
    }
}

describe('homed', () => {
    afterAll(unmade);

    test("a Machinefile's key lands in the home of a real guest, is replaced and taken back, and his lines stay", async () => {
        await over((place, home) => {
            // Given - a home whose owner has a key of his own
            const his = `${publicKey(9)}\n`;
            mkdirSync(join(home, '.ssh'), { mode: 0o700 });
            writeFileSync(join(home, file), his, { mode: 0o600 });
            const first = applied(place, 'first');
            const landed = readFileSync(join(home, file), 'utf8');
            const next = applied(place, 'next');
            const replaced = readFileSync(join(home, file), 'utf8');
            const unset = said(place, [
                'settings',
                'unset',
                'authorized-key',
                '--on',
                'dev',
                '--yes',
            ]);

            // Then - each apply ran its reviewed plan, one block at a time
            expect([first, next].flat().map((ran) => ran.exit)).toStrictEqual([0, 0, 0, 0]);
            expect(landed).toBe(
                `${his}# >>> spwn setting authorized-key >>>\n${one}\n# <<< spwn setting authorized-key <<<\n`,
            );
            expect(replaced).toBe(landed.replace(one, two));
            expect([unset.exit, readFileSync(join(home, file), 'utf8')]).toStrictEqual([0, his]);
            expect(statSync(join(home, file)).mode % 0o1000).toBe(0o600);
        });
    }, 90_000);

    test('a key its owner edited fails alone: the other setting is applied and the answer names the way out', async () => {
        await over((place, home) => {
            // Given - the block Spwn wrote, edited on the machine
            applied(place, 'first');
            const edited = readFileSync(join(home, file), 'utf8').replace('owner@mac', 'his@mac');
            writeFileSync(join(home, file), edited);
            const [planned, ran] = applied(place, 'next', '--json');
            const zone = said(place, ['settings', 'show', 'timezone', '--on', 'dev', '--json']);

            // Then - only the timezone changed
            expect(doesOf(planned.stdout)[0]).toContain('cannot set authorized-key');
            expect([ran.exit === 0, readFileSync(join(home, file), 'utf8')]).toStrictEqual([
                false,
                edited,
            ]);
            expect(JSON.parse(ran.stdout)).toMatchObject({
                error: {
                    subject:
                        "settings: authorized-key: .ssh/authorized_keys: a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written; to keep your edit, run `settings unset authorized-key --on dev`: Spwn leaves the block and stops managing it; take the setting out of the Machinefile too. To give it back to Spwn, run the same command, delete the block with its markers, then set it again; 1 other step(s) ran",
                },
            });
            expect(JSON.parse(zone.stdout)).toMatchObject({ data: { value: 'europe/paris' } });
        });
    }, 90_000);

    test('a refused key that reads as a secret is said nowhere: in text, in JSON, or in what the engine keeps', async () => {
        await over((place, home) => {
            // Given - a private key where a public one belongs, asked directly and by a file
            chmodSync(home, 0o755);
            const set = ['settings', 'set', 'authorized-key', secret, '--on', 'dev'];
            const plan = ['machinefile', 'plan', '--on', 'dev', '@own/bad'];
            const answers = [set, plan].flatMap((words) => [
                said(place, words),
                said(place, [...words, '--json']),
            ]);
            const kept = inTree(['grep', '-rlaF', body, place.state, place.data]);

            // Then - every answer refuses the value itself without it, and no file but the source's own clone holds it
            expect(
                answers.map((ran) => /private key/u.test(ran.stdout + ran.stderr)),
            ).toStrictEqual([true, true, true, true]);
            expect(answers.map((ran) => ran.exit === 0)).toStrictEqual([
                false,
                false,
                false,
                false,
            ]);
            expect(JSON.stringify(answers)).not.toContain(body);
            expect(
                kept.stdout
                    .split('\n')
                    .filter((name) => name !== '' && !name.includes('/sources/')),
            ).toStrictEqual([]);
        });
    }, 90_000);
});
