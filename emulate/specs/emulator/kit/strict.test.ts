import { createHash } from 'node:crypto';

import { attestation } from '../../../src/attested.ts';
import { mapTree } from '../../../src/case.ts';
import { macOS, ubuntu } from '../../../src/kit.ts';
import { refusal } from '../../../src/proof.ts';
import { unseen } from '../../../src/refused.ts';
import { settled } from '../../../src/settle.ts';
import { packageData } from '../../__setup__/data.ts';

const kit = mapTree(packageData().files);

const answers =
    'description: true answers\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n';

const file = 'programs/true/cases/answers.spec.yaml';

function row(bytes: string): string {
    const hash = createHash('sha256').update(bytes).digest('hex');
    return `- case: ${file}\n  hash: sha256:${hash}\n  host: bench\n  runner: 0000000\n  at: '2026-12-01T00:00:00Z'\n`;
}

describe('strict', () => {
    afterEach(settled);

    test('the attested files are read unchanged: each row its case, host, runner and moment', () => {
        // Given - the kit's attested rows and pending list, read as they are, and the rows counted in their own files
        const read = attestation(kit);
        const files = kit.files.filter((path) => path.startsWith('attested/'));
        const written = files.flatMap((path) =>
            (kit.read(path) ?? '').split('\n').filter((line) => line.startsWith('- case: ')),
        );
        const systems = new Set(
            files.map((path) => path.slice('attested/'.length, -'.yaml'.length)),
        );

        // Then - every row of every file, each of its file's system with its host, runner and moment, leaves exactly the pending list
        expect(
            read.rows.map((each) => [
                systems.has(each.system),
                each.host !== '',
                /^[0-9a-f]{40}$/u.test(each.runner),
                !Number.isNaN(Date.parse(each.at)),
            ]),
        ).toStrictEqual(read.rows.map(() => [true, true, true, true]));
        expect([read.rows.length, read.pending]).toStrictEqual([written.length, read.waiting]);
    });

    test('an answer no real run attested is marked so and counted', () => {
        // Given - `true` on Ubuntu, where a real run attested it, and `id -u` on a Mac, where the real run disagreed
        const linux = ubuntu(packageData()).boot({});
        const mac = macOS(packageData()).boot({});

        // Then - the first is attested, the second marked and counted
        expect([
            linux.run(['true']).attested,
            linux.unattested,
            mac.run(['id', '-u']).attested,
            mac.unattested,
        ]).toStrictEqual([true, [], false, ['id -u']]);
    });

    test('a claim is attested on a system only when every case that runs it there is', () => {
        // Given - curl on Ubuntu, whose unresolved host a real run attested and whose healthy server none did
        const linux = ubuntu(packageData()).boot({});
        const unresolved = linux.run([
            'curl',
            '-fsS',
            '-o',
            '/dev/null',
            '--max-time',
            '5',
            '--',
            'http://web.invalid/',
        ]);

        // Then - its answer is not attested, and is counted
        expect([unresolved.exit, unresolved.attested, linux.unattested]).toStrictEqual([
            6,
            false,
            ['curl -fsS -o /dev/null --max-time 5 -- <url>'],
        ]);
    });

    test('every answer no real run attested is a line of unattested.txt, and an attested one is none', () => {
        // Given - what the files attest
        const read = attestation(kit);

        // Then - the list is exactly the answers no real run attested
        expect(read.listed).toStrictEqual(read.unattested);
    });

    test('an answer beyond its attested row, which no line declares, is refused', () => {
        // Given - a Mac held to files that attest nothing and list nothing
        const bare = macOS({ files: {}, path: 'specs/systems' });

        // Then - its answer is refused
        expect(refusal(() => bare.boot({}).run(['true']))).toBe(
            'nobody attested what `true` answers on macos, and no line of specs/systems/unattested.txt waits for it: attest it on macos, or list it there',
        );
    });

    test('a row whose case changed since its run attests it no more', () => {
        // Given - a row of the case's bytes, and a row of other bytes
        const held = macOS({
            files: { [file]: answers, 'attested/macos.yaml': row(answers) },
            path: 'specs/systems',
        });
        const stale = macOS({
            files: { [file]: answers, 'attested/macos.yaml': row(`${answers}\n`) },
            path: 'specs/systems',
        });

        // Then - the first attests the answer, the second does not
        expect([
            held.boot({}).run(['true']).attested,
            refusal(() => stale.boot({}).run(['true'])).startsWith(
                'nobody attested what `true` answers on macos',
            ),
        ]).toStrictEqual([true, true]);
    });

    test('a run refused inside a proof fails it, though the code that ran it caught the refusal', () => {
        // Given - a refusal the code under proof caught
        const machine = ubuntu(packageData()).boot({});
        const caught = refusal(() => machine.run(['frobnicate']));

        // Then - settling the machine fails the proof
        expect([
            caught,
            refusal(() => {
                machine.settle();
            }),
        ]).toStrictEqual([
            'nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case',
            'a fake system refused 1 run: nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case',
        ]);
    });

    test('a refusal the code under proof swallowed is named at the end of its test, unread', () => {
        // Given - a refusal caught and dropped by the code under proof, which never settles its machine
        const machine = ubuntu(packageData()).boot({});
        let swallowed = 0;
        try {
            machine.run(['frobnicate']);
        } catch {
            swallowed += 1;
        }

        // Then - it is among the refusals no proof read
        expect([swallowed, unseen()]).toStrictEqual([
            1,
            ['nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case'],
        ]);
    });
});
