import { held } from '../../../../../kernel/failure/failure.ts';
import { archived, entered } from '../archive.ts';

const encoder = new TextEncoder();

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

// value: one ustar header of a kind the copy never writes, as a guest's archive may hold it.
function header(name: string, flag: string, link = ''): Uint8Array {
    const block = new Uint8Array(512);
    const field = (at: number, width: number, value: string): void => {
        block.set(encoder.encode(value).subarray(0, width), at);
    };
    field(0, 100, name);
    field(100, 8, octal(0o644, 8));
    field(108, 8, octal(0, 8));
    field(116, 8, octal(0, 8));
    field(124, 12, octal(0, 12));
    field(136, 12, octal(0, 12));
    field(148, 8, '        ');
    field(156, 1, flag);
    field(157, 100, link);
    field(257, 8, 'ustar\u000000');
    field(
        148,
        8,
        octal(
            block.reduce((sum, one) => sum + one, 0),
            7,
        ),
    );
    return block;
}

function read(archive: Uint8Array): readonly string[] {
    const seen: string[] = [];
    entered(archive, {
        file: (name, bytes, mode) => {
            seen.push(`${mode.toString(8)} ${name} ${new TextDecoder().decode(bytes)}`);
        },
        folder: (name, mode) => {
            seen.push(`${mode.toString(8)} ${name}/`);
        },
    });
    return seen;
}

function refusal(archive: Uint8Array): string {
    try {
        read(archive);
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return 'none';
}

function joined(...parts: readonly Uint8Array[]): Uint8Array {
    return new Uint8Array(parts.flatMap((part) => [...part]));
}

describe('archive', () => {
    test('a folder archived is read back entry by entry, a long name whole, accents and all, each file with its bits of permission', () => {
        // Given - a folder, a file under it, and a file whose path is past a header's hundred bytes
        const long = `${'deep/'.repeat(30)}file.txt`;
        const accented = `${'\u00E9t\u00E9/'.repeat(30)}\u{1F642} file.txt`;
        const archive = archived([
            { bytes: new Uint8Array(), folder: true, mode: 0o755, name: 'sub' },
            { bytes: encoder.encode('a\n'), folder: false, mode: 0o755, name: 'sub/a.txt' },
            { bytes: encoder.encode('long\n'), folder: false, mode: 0o600, name: long },
            { bytes: encoder.encode('\u00E9\n'), folder: false, mode: 0o644, name: accented },
        ]);

        // When - it is read
        const seen = read(archive);

        // Then - every entry, under its own name, with its own bits
        expect(seen).toStrictEqual([
            '755 sub/',
            '755 sub/a.txt a\n',
            `600 ${long} long\n`,
            `644 ${accented} \u00E9\n`,
        ]);
    });

    test('an archive that holds a link, a device, or a path that climbs out or is absolute is refused whole', () => {
        // Given - archives each holding one entry a copy never lands
        const end = new Uint8Array(1024);
        const archives = [
            joined(header('./etc', '2', '/etc'), end),
            joined(header('./hard', '1', 'other'), end),
            joined(header('./dev', '3'), end),
            joined(header('../out', '0'), end),
            joined(header('a/../../out', '0'), end),
            joined(header('/etc/passwd', '0'), end),
            joined(header('./fifo', '6'), end),
        ];

        // When - each is read
        const said = archives.map((archive) => refusal(archive));

        // Then - each is a bad path
        expect(said).toStrictEqual(
            Array.from({ length: archives.length }, () => 'machine.bad-path'),
        );
    });
});
