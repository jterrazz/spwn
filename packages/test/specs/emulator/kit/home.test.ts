import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const home = join(import.meta.dir, '..', '..', '..', 'systems');

type Row = { readonly case: string; readonly system: string; readonly hash: string };

function rowsOf(): readonly Row[] {
    return ['macos', 'ubuntu-24.04'].flatMap((system) => {
        const text = readFileSync(join(home, 'attested', `${system}.yaml`), 'utf8');
        return [
            ...text.matchAll(/^- case: (?<path>\S+)\n {2}hash: (?<hash>sha256:[0-9a-f]{64})$/gmu),
        ].map((found): Row => ({
            case: found.groups?.path ?? '',
            hash: found.groups?.hash ?? '',
            system,
        }));
    });
}

function atHome(path: string): Uint8Array {
    return readFileSync(join(home, path));
}

function hashed(bytes: Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function stale(read: (path: string) => Uint8Array): readonly string[] {
    return rowsOf()
        .filter((row) => hashed(read(row.case)) !== row.hash)
        .map((row) => `${row.system}: ${row.case}`);
}

describe('home', () => {
    test('the 72 attested rows each hold the bytes of the case file at the data home of the package', () => {
        // Given - every row of both attested files, and the case file each names under the package's systems folder

        // Then - there are 72 rows, and each hash is the hash of its case file as it is at its home
        expect([rowsOf().length, stale(atHome)]).toStrictEqual([72, []]);
    });

    test('one byte changed in a case file makes its row stale, and no other', () => {
        // Given - the first row's case read with its last byte changed
        const [first] = rowsOf();
        const changed = (path: string): Uint8Array => {
            const bytes = new Uint8Array(atHome(path));
            if (path === first?.case) {
                bytes[bytes.length - 1] = ((bytes.at(-1) ?? 0) + 1) % 256;
            }
            return bytes;
        };

        // Then - that row alone is stale, in the system that holds it
        expect(stale(changed)).toStrictEqual([`${first?.system ?? ''}: ${first?.case ?? ''}`]);
    });
});
