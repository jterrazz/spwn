import { attest } from '../../../double/src/attest.ts';
import type { Ask, Marks } from '../../../double/src/attest.ts';
import { settled } from '../../../double/src/settle.ts';
import { packageData } from '../../__setup__/data.ts';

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
});
