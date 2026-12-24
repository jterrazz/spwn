import { packageData } from '../../../case/own.ts';
import { attest } from '../../../double/src/attest.ts';
import type { Ask, Marks } from '../../../double/src/attest.ts';
import { settled } from '../../../double/src/settle.ts';

const marks: Marks = {
    at: '2026-12-02T10:00:00Z',
    host: 'guest',
    image: 'base-macos tmp-desktop1-build',
    release: 'macOS 26.6.2',
    runner: 'emulate',
};

const root = 'programs/df/emulated/root-seeded-on-darwin.spec.yaml';

const header = 'Filesystem     1024-blocks     Used Available Capacity  Mounted on\n';
const body = '/dev/disk2s1s1    77612960 12342820  15202476    45%    /\n';

// value: a machine as the real program lists it, its members at other places than a case writes them.
function member(name: string): string {
    return `{"State":"stopped","Name":"${name}","Size":0,"Running":false,"Source":"local","Accessed":"2026-12-24T11:26:02Z","Disk":0}`;
}

function answering(stdout: string): Ask {
    return () => ({ exit: 0, stderr: '', stdout });
}

describe('attest', () => {
    afterEach(settled);

    test('a real run that prints what a case says, its counters by shape, is a row of that case', () => {
        // Given - the df of a Mac as the guest printed it, and the case of its root
        const done = attest(packageData(), root, answering(header + body), marks);

        // Then - no finding, and a row that names the case and the hash of its bytes
        expect([
            done.findings,
            done.row.startsWith(`- case: ${root}\n  hash: sha256:`),
        ]).toStrictEqual([[], true]);
    });

    test('a header one space off, or a counter printed empty, is no attestation and no row', () => {
        // Given - the same print with Capacity padded by one space, and with the Used column blank
        const off = attest(
            packageData(),
            root,
            answering(header.replace('Capacity  Mounted', 'Capacity Mounted') + body),
            marks,
        );
        const blank = attest(
            packageData(),
            root,
            answering(header + body.replace('12342820', '        ')),
            marks,
        );

        // Then - each is a finding on its stdout, and neither writes a row
        expect([off.findings.length, off.row, blank.findings.length, blank.row]).toStrictEqual([
            1,
            '',
            1,
            '',
        ]);
    });

    test('a path that is no case of the emulator is no attestation', () => {
        // Given - the old case of the shared folder, which `dropped.txt` names
        const done = attest(
            packageData(),
            'programs/id/cases/user.spec.yaml',
            answering('502\n'),
            marks,
        );

        // Then - it says so
        expect(done.findings).toStrictEqual([
            'programs/id/cases/user.spec.yaml: is no case of the emulator',
        ]);
    });

    test('members of JSON in any order are the answer of a scenario that says so, and of no other', () => {
        // Given - the machines as the real program lists them, each member at another place, and a value of another
        const path = 'programs/tart/cases/list-json.spec.yaml';
        const listed = `[${member('alpha')},${member('zeta')}]`;
        const pretty = `${JSON.stringify(JSON.parse(listed), undefined, 2).replaceAll('": ', '" : ')}\n`;
        const findings = (stdout: string): number =>
            attest(packageData(), path, answering(stdout), marks).findings.length;

        // When - gh, whose scenario promises no order, prints a case of its own, then its members in another
        const unordered = 'programs/gh/cases/listed.spec.yaml';
        const text =
            'description: gh\nruns:\n    - command: api user --jq .login\n      exit: 0\n      stdout: |\n          {\n            "a": 1,\n            "b": 2\n          }\n';
        const ordered = ['{\n  "a": 1,\n  "b": 2\n}\n', '{\n  "b": 2,\n  "a": 1\n}\n'].map(
            (stdout) =>
                attest(
                    { files: { [unordered]: text }, path: '' },
                    unordered,
                    answering(stdout),
                    marks,
                ).findings.length,
        );

        // Then - the order of members alone changes Tart's answer in nothing, and gh's it does
        expect([
            findings(pretty),
            findings(pretty.replace('"stopped"', '"running"')),
            findings(pretty.replace('alpha', 'other').replace('zeta', 'alpha')),
            ...ordered,
        ]).toStrictEqual([0, 1, 1, 0, 1]);
    });
});
