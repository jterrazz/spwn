import { createHash } from 'node:crypto';

import { packageData } from '../../../case/own.ts';
import { attest } from '../../../double/src/attest.ts';
import { attestation } from '../../../double/src/attested.ts';
import { mapTree } from '../../../double/src/case.ts';
import { memoryPackageData } from '../../../double/src/data.ts';
import { macOS, ubuntu } from '../../../double/src/held-systems.ts';
import { refusal } from '../../../double/src/proof.ts';
import { unread } from '../../../double/src/refused.ts';
import { settled } from '../../../double/src/settle.ts';
import { all } from '../../../double/src/systems.ts';

const system = mapTree(packageData().files);

const answers =
    'description: true answers\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: ""\n      exit: 0\n';

const file = 'programs/true/cases/answers.spec.yaml';

// value: the release a row of the Mac's file says.
const mac = 'macOS 26.6.2';

function row(bytes: string, at = file, release = 'Ubuntu 24.04.5 LTS'): string {
    const hash = createHash('sha256').update(bytes).digest('hex');
    return `- case: ${at}\n  hash: sha256:${hash}\n  release: ${release}\n  host: bench\n  runner: 0000000\n  at: '2026-12-01T00:00:00Z'\n`;
}

describe('strict', () => {
    afterEach(settled);

    test('the attested files are read unchanged: each row its case, host, runner and moment', () => {
        // Given - the system's attested rows and pending list, read as they are, and the rows counted in their own files
        const read = attestation(system);
        const files = system.files.filter((path) => path.startsWith('attested/'));
        const written = files.flatMap((path) =>
            (system.read(path) ?? '').split('\n').filter((line) => line.startsWith('- case: ')),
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
        // Given - `true` on Ubuntu, where a real run attested it, and `netstat -ib` on a Mac, which no real run has attested
        const linux = ubuntu(packageData()).boot({});
        const macHere = macOS(packageData()).boot({});

        // Then - the first is attested, the second marked and counted
        expect([
            linux.run(['true']).attested,
            linux.unattested,
            macHere.run(['netstat', '-ib']).attested,
            macHere.unattested,
        ]).toStrictEqual([true, [], false, ['netstat -ib']]);
    });

    test('a row attests a case no more once a file it starts from changed, nor when its release is another system’s', () => {
        // Given - a removal that starts from one file, and the row a real run of it on Ubuntu left
        const path = 'programs/rm/cases/force.spec.yaml';
        const held = 'programs/rm/cases/__fixtures__/held/notes.txt';
        const files = { [held]: system.read(held) ?? '', [path]: system.read(path) ?? '' };
        const { row: left } = attest(
            memoryPackageData(files, 'a removal'),
            path,
            () => ({ exit: 0, stderr: '', stdout: '' }),
            { at: '', host: '', image: '', release: 'Ubuntu 24.04.5 LTS', runner: '' },
        );
        const pending = (rows: string, bytes = files[held] ?? ''): readonly string[] =>
            attestation(
                mapTree({ ...files, 'attested/ubuntu-24.04.yaml': rows, [held]: bytes }),
                all().filter((each) => each.name === 'ubuntu-24.04'),
            ).pending;

        // Then - the row holds for the same files on the same system alone
        expect([
            pending(left),
            pending(left, 'other notes\n'),
            pending(left.replace('Ubuntu 24.04.5 LTS', mac)),
        ]).toStrictEqual([[], [path], [path]]);
    });

    test('a scenario is attested on a system only when every case that runs it there is', () => {
        // Given - only the unresolved case has a row, though both exercise the same scenario
        const missing = 'programs/curl/cases/unresolved-on-linux.spec.yaml';
        const healthy = 'programs/curl/cases/healthy-on-linux.spec.yaml';
        const first = system.read('programs/curl/cases/unresolved.spec.yaml') ?? '';
        const data = memoryPackageData(
            {
                [missing]: first,
                [healthy]: system.read('programs/curl/cases/healthy.spec.yaml') ?? '',
                'attested/ubuntu-24.04.yaml': row(first, missing),
                'pending.txt': healthy,
                'unattested.txt': 'ubuntu-24.04: curl -fsS -o /dev/null --max-time 5 -- <url>',
            },
            'two curl cases',
        );
        const held = attestation(mapTree(data.files));
        const linux = ubuntu(data).boot({});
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
        expect(held.rows.map((item) => item.case)).toStrictEqual([missing]);
        expect(held.pending).toStrictEqual([healthy]);
        expect([unresolved.exit, unresolved.attested, linux.unattested]).toStrictEqual([
            6,
            false,
            ['curl -fsS -o /dev/null --max-time 5 -- <url>'],
        ]);
    });

    test('every answer no real run attested is a line of unattested.txt, and an attested one is none', () => {
        // Given - what the files attest
        const read = attestation(system);

        // Then - the list is exactly the answers no real run attested
        expect(read.listed).toStrictEqual(read.unattested);
    });

    test('an answer beyond its attested row, which no line declares, is refused', () => {
        // Given - a Mac held to files that attest nothing and list nothing
        const bare = macOS(memoryPackageData({}, 'a folder in memory'));

        // Then - its answer is refused
        expect(refusal(() => bare.boot({}).run(['true']))).toBe(
            'nobody attested what `true` answers on macos, and no line of a folder in memory/unattested.txt waits for it: attest it on macos, or list it there',
        );
    });

    test('a row whose case changed since its run attests it no more', () => {
        // Given - a row of the case's bytes, and a row of other bytes whose answer the folder lists as unattested
        const linux = { 'attested/ubuntu-24.04.yaml': row(answers) };
        const held = macOS(
            memoryPackageData(
                { [file]: answers, 'attested/macos.yaml': row(answers, file, mac), ...linux },
                'a folder in memory',
            ),
        );
        const stale = macOS(
            memoryPackageData(
                {
                    [file]: answers,
                    'attested/macos.yaml': row(`${answers}\n`, file, mac),
                    'pending.txt': `${file}\n`,
                    'unattested.txt': 'macos: true\n',
                    ...linux,
                },
                'a folder in memory',
            ),
        );

        // Then - the first attests the answer, the second answers it unattested
        expect([
            held.boot({}).run(['true']).attested,
            stale.boot({}).run(['true']).attested,
        ]).toStrictEqual([true, false]);
    });

    test('a row a caller adds, with its case own hash, is refused: the ledgers no longer say what the cases leave', () => {
        // Given - ledgers that attest nothing, the same with a hand-made row for the case, and with a line no case stands behind
        const ledgers = {
            [file]: answers,
            'pending.txt': `${file}\n`,
            'unattested.txt': 'macos: true\nubuntu-24.04: true\n',
        };
        const path = 'a folder in memory';
        const forged = memoryPackageData(
            {
                ...ledgers,
                'attested/macos.yaml': row(answers, file, mac),
                'attested/ubuntu-24.04.yaml': row(answers),
            },
            path,
        );
        const edited = memoryPackageData(
            { ...ledgers, 'unattested.txt': `${ledgers['unattested.txt']}macos: uname\n` },
            path,
        );

        // Then - the honest folder is taken, and each of the others is refused naming the list it leaves false
        expect(refusal(() => macOS(memoryPackageData(ledgers, path)))).toBe('answered');
        const refused = refusal(() => macOS(forged));
        expect(refused).toContain(`the ledgers of ${path} are not what its cases say`);
        expect(refused).toContain(
            'its unattested.txt says [macos: true, ubuntu-24.04: true], and its cases leave [] unattested',
        );
        expect(refused).toContain(`its pending.txt says [${file}], and the cases pending are []`);
        expect(refusal(() => ubuntu(edited))).toContain(
            'its unattested.txt says [macos: true, ubuntu-24.04: true, macos: uname]',
        );
    });

    test('a folder the package did not read is refused, whatever it holds: a literal, a spread, an assigned copy', () => {
        // Given - a literal that declares a stand-in, a literal with a consistent forged row for `true`, and two copies of a folder
        const path = 'a folder in memory';
        const sealed = memoryPackageData({ 'declared.txt': 'zzprobe\n' }, path);
        const declared = { files: { 'declared.txt': 'zzprobe\n' }, path };
        const attested = {
            files: {
                [file]: answers,
                'attested/macos.yaml': row(answers, file, mac),
                'attested/ubuntu-24.04.yaml': row(answers),
            },
            path,
        };
        const spread = { ...sealed };
        const assigned = { ...sealed };

        // Then - each is refused by the same sentence, and the sealed folder itself is taken
        const sentence = `the data of ${path} was not read by the package: a machine takes the package's data a loader read from a path, and a copy, a spread, a literal or an extension's folder is refused`;
        expect([
            refusal(() => macOS(declared)),
            refusal(() => macOS(attested)),
            refusal(() => ubuntu(spread)),
            refusal(() => ubuntu(assigned)),
            refusal(() => ubuntu(sealed)),
        ]).toStrictEqual([sentence, sentence, sentence, sentence, 'answered']);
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
            'an emulated system refused 1 run: nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case',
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
        expect([swallowed, unread()]).toStrictEqual([
            1,
            ['nobody has proven what `frobnicate` answers on ubuntu-24.04: add a case'],
        ]);
    });
});
