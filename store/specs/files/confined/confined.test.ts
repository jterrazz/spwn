import { folderOf } from '../../../files.ts';
import { refusal } from '../../__setup__/said.ts';
import { held } from '../__setup__/folder.ts';
import type { Held } from '../__setup__/folder.ts';

describe('confined', () => {
    let given: Held;

    beforeEach(() => {
        given = held();
    });

    afterEach(() => {
        given.remove();
    });

    test('a path that climbs, starts at the root, holds a NUL or is no clean name is refused before any file is read', () => {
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
            'plugins\\ok.yaml',
            '',
            '..',
            '.',
        ];

        // When - each is read
        const said = paths.map((path) => refusal(() => files.read(path)));

        // Then - each is refused in the one sentence of an unclean path, which never repeats it
        expect(said).toStrictEqual(paths.map(() => 'it is no clean path inside the store'));
    });

    test('a link, to a file or to a folder, is refused whatever it points at', () => {
        // Given - a link to the secret beside the store and a link to the folder that holds it
        const files = folderOf(given.root);
        const paths = ['plugins/link.yaml', 'plugins/out/secret'];

        // When - each is read
        const said = paths.map((path) => refusal(() => files.read(path)));

        // Then - each is refused as a link, and the secret is never given
        expect(said).toStrictEqual(paths.map(() => 'it goes through a link'));
    });

    test('a file outside the kinds the store carries, a hidden file and a file that is not there are refused', () => {
        // Given - the store, whose root file is not carried, and a folder of it that holds a hidden file
        const files = folderOf(given.root);
        const paths = ['zone.yaml', 'plugins/_hidden.yaml', 'plugins/none.yaml', 'plugins'];

        // When - each is read
        const said = paths.map((path) => refusal(() => files.read(path)));

        // Then - each is refused as no file the store carries
        expect(said).toStrictEqual(paths.map(() => 'it is no file the store carries'));
    });

    test('a file of a kind is read as it is written, and the names list those files alone', () => {
        // Given - the store
        const files = folderOf(given.root);

        // When - the one file it carries is read and the names are listed
        const read = new TextDecoder().decode(files.read('plugins/ok.yaml'));

        // Then - its bytes are the file's, and no link, hidden file or file of the root is listed
        expect([read, files.names()]).toStrictEqual(['kind: plugin\n', ['plugins/ok.yaml']]);
    });
});
