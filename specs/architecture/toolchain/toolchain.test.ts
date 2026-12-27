import { foldersOf, unitsOf, unlisted, unread, untyped } from './__setup__/unread.ts';

const TREE = [
    '.github/release.ts',
    '__drafts__/old/src/kept.ts',
    '__drafts__/old/studio.config.ts',
    'apps/main.ts',
    'apps/studio.config.ts',
    'apps/desktop/.cache/page.ts',
    'apps/desktop/studio.config.ts',
    'apps/desktop/src/page.tsx',
    'apps/desktop/src/page.css',
    'apps/desktop/specs/page.spec.ts',
    'studio.config.ts',
    'packages/ui/theme/theme.ts',
];

describe('toolchain', () => {
    test('a unit owns the sources below its folders, but for those of a deeper one', () => {
        // Given - a tree of three units, one of them with a source at its root alone
        const units = unitsOf(TREE);

        // Then - each source has one owner, and hidden folders, drafts and root files have none
        expect(units).toStrictEqual([
            { name: 'apps/desktop', sources: ['src/page.tsx', 'specs/page.spec.ts'] },
            { name: '.', sources: ['packages/ui/theme/theme.ts'] },
        ]);
        expect(units.map(foldersOf)).toStrictEqual([['src', 'specs'], ['packages']]);
    });

    test('a layer check that reads no source, or all but one, is said with its unit', () => {
        // Given - a unit of two sources
        const unit = { name: 'apps/desktop', sources: ['src/page.tsx', 'specs/page.spec.ts'] };

        // Then - nothing read and one left out are both said, and the whole is not
        expect(unread(unit, [])).toBe(
            'apps/desktop: the layer check reads 0 of its 2 sources, not src/page.tsx',
        );
        expect(unread(unit, ['src/page.tsx', 'react'])).toBe(
            'apps/desktop: the layer check reads 1 of its 2 sources, not specs/page.spec.ts',
        );
        expect(unread(unit, ['specs/page.spec.ts', 'src/page.tsx'])).toBeUndefined();
    });

    test('a program that holds no source is a sentence, and any other failure the words of the compiler', () => {
        // Given - what the compiler answers of a new package, and of a config it cannot parse
        const empty =
            "error TS18003: No inputs were found in config file '/work/apps/new/tsconfig.json'.";

        // Then - the first is said in a sentence, the second as it came, each with its config
        expect(unlisted('apps/new/tsconfig.json', empty)).toBe(
            'apps/new/tsconfig.json: this tsconfig holds no source',
        );
        expect(unlisted('apps/tsconfig.json', "error TS1005: '}' expected.")).toBe(
            "apps/tsconfig.json: error TS1005: '}' expected.",
        );
    });

    test('a source no program types is said, but for a draft and a script of JavaScript', () => {
        // Given - a tree of which one program types two sources
        const typed = ['apps/main.ts', 'packages/ui/theme/theme.ts'];
        const tree = ['__drafts__/old/src/kept.ts', 'apps/run.mjs', 'apps/page.tsx', ...typed];

        // Then - the page alone is left
        expect(untyped(tree, typed)).toStrictEqual(['apps/page.tsx: no tsconfig types it']);
    });
});
