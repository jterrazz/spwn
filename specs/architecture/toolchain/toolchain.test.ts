import { foldersOf, unitsOf, unlisted, unread, untyped } from './__setup__/unread.ts';

const TREE = [
    '.github/release.ts',
    '__drafts__/old/src/kept.ts',
    '__drafts__/old/studio.config.ts',
    'app/main.ts',
    'app/studio.config.ts',
    'app/desktop/.cache/page.ts',
    'app/desktop/studio.config.ts',
    'app/desktop/src/page.tsx',
    'app/desktop/src/page.css',
    'app/desktop/specs/page.spec.ts',
    'studio.config.ts',
    'ui/theme/theme.ts',
];

describe('toolchain', () => {
    test('a unit owns the sources below its folders, but for those of a deeper one', () => {
        // Given - a tree of three units, one of them with a source at its root alone
        const units = unitsOf(TREE);

        // Then - each source has one owner, and hidden folders, drafts and root files have none
        expect(units).toStrictEqual([
            { name: 'app/desktop', sources: ['src/page.tsx', 'specs/page.spec.ts'] },
            { name: '.', sources: ['ui/theme/theme.ts'] },
        ]);
        expect(units.map(foldersOf)).toStrictEqual([['src', 'specs'], ['ui']]);
    });

    test('a layer check that reads no source, or all but one, is said with its unit', () => {
        // Given - a unit of two sources
        const unit = { name: 'app/desktop', sources: ['src/page.tsx', 'specs/page.spec.ts'] };

        // Then - nothing read and one left out are both said, and the whole is not
        expect(unread(unit, [])).toBe(
            'app/desktop: the layer check reads 0 of its 2 sources, not src/page.tsx',
        );
        expect(unread(unit, ['src/page.tsx', 'react'])).toBe(
            'app/desktop: the layer check reads 1 of its 2 sources, not specs/page.spec.ts',
        );
        expect(unread(unit, ['specs/page.spec.ts', 'src/page.tsx'])).toBeUndefined();
    });

    test('a program that holds no source is a sentence, and any other failure the words of the compiler', () => {
        // Given - what the compiler answers of a new package, and of a config it cannot parse
        const empty =
            "error TS18003: No inputs were found in config file '/work/app/new/tsconfig.json'.";

        // Then - the first is said in a sentence, the second as it came, each with its config
        expect(unlisted('app/new/tsconfig.json', empty)).toBe(
            'app/new/tsconfig.json: this tsconfig holds no source',
        );
        expect(unlisted('app/tsconfig.json', "error TS1005: '}' expected.")).toBe(
            "app/tsconfig.json: error TS1005: '}' expected.",
        );
    });

    test('a source no program types is said, but for a draft and a script of JavaScript', () => {
        // Given - a tree of which one program types two sources
        const typed = ['app/main.ts', 'ui/theme/theme.ts'];
        const tree = ['__drafts__/old/src/kept.ts', 'app/run.mjs', 'app/page.tsx', ...typed];

        // Then - the page alone is left
        expect(untyped(tree, typed)).toStrictEqual(['app/page.tsx: no tsconfig types it']);
    });
});
