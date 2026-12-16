import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import { desktop } from '../macos.ts';

// value: the folder of the app's code, and its entries.
const SOURCE = fileURLToPath(new URL('../../', import.meta.url));
const SPECS = fileURLToPath(new URL('../../../specs/', import.meta.url));

// value: the files a glob of the window names: every folder under its stem holding the file it ends with.
function globbed(from: string, pattern: string): string[] {
    const [stem = '', file = ''] = pattern.split('/*/');
    const folder = join(dirname(from), stem);
    return readdirSync(folder)
        .map((name) => join(folder, name, file))
        .filter((path) => existsSync(path));
}

// value: every file of code a module loads at run time, by its imports and its globs, at any depth; an import of types
// value: alone loads nothing, so it is not followed.
function loaded(entry: string): ReadonlySet<string> {
    const seen = new Set<string>();
    const visit = (file: string): void => {
        if (seen.has(file) || !existsSync(file)) {
            return;
        }
        seen.add(file);
        const text = readFileSync(file, 'utf8');
        const imports = Array.from(
            text.matchAll(/^import (?!type )[^;]*?'(?<path>\.[^'?]+)[^']*';/gmu),
            (found) => join(dirname(file), found.groups?.path ?? ''),
        );
        const globs = Array.from(
            text.matchAll(/import\.meta\.glob<\w+>\(\s*'(?<pattern>\.[^']+)'/gu),
            (found) => globbed(file, found.groups?.pattern ?? ''),
        ).flat();
        for (const next of [...imports, ...globs]) {
            visit(next);
        }
    };
    visit(entry);
    return seen;
}

const fixtureIn = (files: ReadonlySet<string>): string[] =>
    [...files]
        .map((file) => relative(SOURCE, file))
        .filter((file) => file.startsWith('infrastructure/outbound/fixture/'));

const pagesIn = (files: ReadonlySet<string>): boolean =>
    [...files].some((file) => file.endsWith(join('inbound/window/pages/overview/page.tsx')));

describe('macos', () => {
    // invariant: the window of macOS says the name its process names, and no name of its own: where no process names
    // invariant: one, it opens no window (NEXT-NAMES read finding 2, no product default).
    test('the native entry fills the root before opening the window', () => {
        // Given - the macOS entry
        const source = readFileSync(join(SOURCE, 'composition/macos.ts'), 'utf8');
        // Then - the root gets its class before rendering
        expect(source).toContain(
            "globalThis.document.documentElement.classList.add('window-native')",
        );
        expect(source.indexOf('window-native')).toBeLessThan(
            source.indexOf('.open(globalThis.document)'),
        );
    });

    test('the desktop of macOS opens no window where no process names its app', async () => {
        // Given - no process of the desktop, so nothing answers what its launch is

        // When - the desktop of macOS is started
        const started = desktop(undefined);

        // Then - it refuses, by why, and never opens a window in a name of its own
        await expect(started).rejects.toThrow(
            'the process of the desktop named no app, so no window is opened in its name',
        );
    });

    // invariant: a release holds no fixture (README, "What a launch draws"): its entry hands the desktop none, so no
    // invariant: module of the fixture is loaded by it; the entry of a build of development, which hands it, loads it.
    test('the entry of a release loads the window and no module of the fixture; a build of development loads both', () => {
        // Given - what the entry of a release and the entry of a build of development load
        const release = loaded(join(SOURCE, 'macos.ts'));
        const development = loaded(join(SPECS, 'website/__setup__/next.ts'));

        // Then - both load the window's pages, and the fixture is loaded by the build of development alone
        expect([pagesIn(release), pagesIn(development)]).toStrictEqual([true, true]);
        expect(fixtureIn(release)).toStrictEqual([]);
        expect(fixtureIn(development)).toContain('infrastructure/outbound/fixture/fleet.ts');
    });
});
