import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { folderOf } from '../../../files.ts';
import { refusal } from '../../__setup__/said.ts';

// value: a store made for one proof and a folder beside it that holds what the store must never give: the store holds
// `plugins/ok.yaml`, a hidden file, a link to the secret beside it, a link to the folder that holds it, and a file of its
// root.
type Held = {
    readonly outside: string;
    readonly root: string;
};

// value: the proof run in a store made for it, which is removed with the folder beside it however the proof ends.
function inHeld(proof: (held: Held) => void): void {
    const base = mkdtempSync(join(tmpdir(), 'spwn-store-'));
    const root = join(base, 'store');
    const outside = join(base, 'outside');
    try {
        mkdirSync(join(root, 'plugins'), { recursive: true });
        mkdirSync(outside);
        writeFileSync(join(root, 'plugins', 'ok.yaml'), 'kind: plugin\n');
        writeFileSync(join(root, 'zone.yaml'), 'zone: store\n');
        writeFileSync(join(root, 'plugins', '_hidden.yaml'), 'kind: hidden\n');
        writeFileSync(join(outside, 'secret'), 'never given\n');
        symlinkSync(join(outside, 'secret'), join(root, 'plugins', 'link.yaml'));
        symlinkSync(outside, join(root, 'plugins', 'out'));
        proof({ outside, root });
    } finally {
        rmSync(base, { force: true, recursive: true });
    }
}

describe('confined', () => {
    test('a path that climbs, starts at the root, holds a NUL or is no clean name is refused before any file is read', () => {
        inHeld((given) => {
            // Given - the store, and every way a path leaves it or is no name of one of its files
            const files = folderOf(given.root);
            const paths = [
                '../outside/secret',
                'plugins/../../outside/secret',
                'plugins/../zone.yaml',
                '/etc/passwd',
                `${given.outside}/secret`,
                'plugins/ok.yaml\u0000.txt',
                '\u0000',
                'plugins//ok.yaml',
                './plugins/ok.yaml',
                'plugins/./ok.yaml',
                'plugins/ok.yaml/',
                String.raw`plugins\ok.yaml`,
                '',
                '..',
                '.',
            ];

            // When - each is read
            const said = paths.map((path) => refusal(() => files.read(path)));

            // Then - each is refused in the one sentence of an unclean path, which never repeats it
            expect(said).toStrictEqual(paths.map(() => 'it is no clean path inside the store'));
        });
    });

    test('a link, to a file or to a folder, is refused whatever it points at', () => {
        inHeld((given) => {
            // Given - a link to the secret beside the store and a link to the folder that holds it
            const files = folderOf(given.root);
            const paths = ['plugins/link.yaml', 'plugins/out/secret'];

            // When - each is read
            const said = paths.map((path) => refusal(() => files.read(path)));

            // Then - each is refused as a link, and the secret is never given
            expect(said).toStrictEqual(paths.map(() => 'it goes through a link'));
        });
    });

    test('a file outside the kinds the store carries, a hidden file and a file that is not there are refused', () => {
        inHeld((given) => {
            // Given - the store, whose root file is not carried, and a folder of it that holds a hidden file
            const files = folderOf(given.root);
            const paths = ['zone.yaml', 'plugins/_hidden.yaml', 'plugins/none.yaml', 'plugins'];

            // When - each is read
            const said = paths.map((path) => refusal(() => files.read(path)));

            // Then - each is refused as no file the store carries
            expect(said).toStrictEqual(paths.map(() => 'it is no file the store carries'));
        });
    });

    test('a file of a kind is read as it is written, and the names list those files alone', () => {
        inHeld((given) => {
            // Given - the store
            const files = folderOf(given.root);

            // When - the one file it carries is read and the names are listed
            const read = new TextDecoder().decode(files.read('plugins/ok.yaml'));

            // Then - its bytes are the file's, and no link, hidden file or file of the root is listed
            expect([read, files.names()]).toStrictEqual(['kind: plugin\n', ['plugins/ok.yaml']]);
        });
    });
});
