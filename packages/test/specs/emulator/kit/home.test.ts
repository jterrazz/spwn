import { createHash } from 'node:crypto';

import { packageData } from '../../../case/own.ts';
import { settled } from '../../../double/src/settle.ts';

const { files } = packageData();

type Row = { readonly case: string; readonly system: string; readonly hash: string };

function rowsOf(): readonly Row[] {
    return ['macos', 'ubuntu-24.04'].flatMap((system) => {
        const text = files[`attested/${system}.yaml`] ?? '';
        return [
            ...text.matchAll(/^- case: (?<path>\S+)\n {2}hash: (?<hash>sha256:[0-9a-f]{64})$/gmu),
        ].map((found): Row => ({
            case: found.groups?.path ?? '',
            hash: found.groups?.hash ?? '',
            system,
        }));
    });
}

function atHome(path: string): string {
    return files[path] ?? '';
}

function hashed(text: string): string {
    return `sha256:${createHash('sha256').update(text).digest('hex')}`;
}

function stale(read: (path: string) => string): readonly string[] {
    return rowsOf()
        .filter((row) => hashed(read(row.case)) !== row.hash)
        .map((row) => `${row.system}: ${row.case}`);
}

describe('home', () => {
    afterEach(settled);

    test('every attested row holds the bytes of the case file at the data home of the package', () => {
        // Given - every row of both attested files, and the case file each names under the package's data

        // Then - there is a row, and each hash is the hash of its case file as it is at its home
        expect([rowsOf().length > 0, stale(atHome)]).toStrictEqual([true, []]);
    });

    test('one byte changed in a case file makes its row stale, and no other', () => {
        // Given - the first row's case read with its last byte changed
        const [first] = rowsOf();
        const changed = (path: string): string => {
            const text = atHome(path);
            return path === first?.case
                ? `${text.slice(0, -1)}${String.fromCodePoint((text.codePointAt(text.length - 1) ?? 0) + 1)}`
                : text;
        };

        // Then - that row alone is stale, in the system that holds it
        expect(stale(changed)).toStrictEqual([`${first?.system ?? ''}: ${first?.case ?? ''}`]);
    });
});
