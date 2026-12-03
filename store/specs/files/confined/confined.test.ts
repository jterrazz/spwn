import { carried } from '../../../store.ts';
import { refusal } from '../../__setup__/said.ts';

describe('confined', () => {
    test('a path that climbs, starts at the root, holds a NUL or is no clean name is refused', () => {
        // Given - every way a path leaves the store or is no name of one of its files, and one that is a clean name of a file
        const paths = [
            '../outside/secret',
            'plugins/../../outside/secret',
            'plugins/../plugins/git-signing.yaml',
            '/etc/passwd',
            '/home/plugins/git-signing.yaml',
            'plugins/git-signing.yaml\u0000.txt',
            '\u0000',
            'plugins//git-signing.yaml',
            './plugins/git-signing.yaml',
            'plugins/./git-signing.yaml',
            'plugins/git-signing.yaml/',
            String.raw`plugins\git-signing.yaml`,
            '',
            '..',
            '.',
        ];

        // When - each is named, and the clean name too
        const said = paths.map((path) => refusal(() => carried(path)));

        // Then - each is refused in the one sentence of an unclean path, which never repeats it, and the clean name is given back
        expect(said).toStrictEqual(paths.map(() => 'it is no clean path inside the store'));
        expect(carried('plugins/git-signing.yaml')).toBe('plugins/git-signing.yaml');
    });

    test('a file of no kind, a folder of a kind and a hidden file are refused', () => {
        // Given - the file of the zone, a file of its specs, a folder of a kind and files hidden at any step
        const paths = [
            'zone.yaml',
            'README.md',
            'specs/files/carried/carried.test.ts',
            'node_modules/@spwn/core/package.json',
            'plugins',
            'plugins/_hidden.yaml',
            'plugins/.hidden.yaml',
            'plugins/.git/config',
            'images/_a/ubuntu.yaml',
        ];

        // When - each is named
        const said = paths.map((path) => refusal(() => carried(path)));

        // Then - each is refused as no file the store carries
        expect(said).toStrictEqual(paths.map(() => 'it is no file the store carries'));
    });
});
