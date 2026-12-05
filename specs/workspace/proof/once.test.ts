import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// invariant: the proof is built once, by the script that runs the stories, before the first file starts: a file of the
// invariant: project that built it for itself emptied the folder every other file served from, each build begun while
// invariant: another file's page was loading, so a page asked for in that moment was a 404 or never drew.
const desktop = fileURLToPath(new URL('../../../app/desktop/', import.meta.url));

// value: the scripts of the desktop's package that run the website project.
const RUNNING = ['measure', 'test:stories'];

// value: the command that builds the proof, as those scripts begin.
const BUILD = 'vite build --mode proof && ';

function scriptsOf(): Map<string, unknown> {
    const written: unknown = JSON.parse(readFileSync(`${desktop}package.json`, 'utf8'));
    return new Map<string, unknown>(
        typeof written === 'object' &&
            written !== null &&
            'scripts' in written &&
            typeof written.scripts === 'object' &&
            written.scripts !== null
            ? Object.entries(written.scripts)
            : [],
    );
}

describe('once', () => {
    test('no file of the website project builds the proof for itself', () => {
        // Given - the specification every file of the project is served by
        const written = readFileSync(`${desktop}specs/website/website.specification.ts`, 'utf8');

        // Then - it declares no command to run before its server starts
        expect(written).not.toMatch(/\bbefore\s*:/u);
    });

    test.each(RUNNING)('the script %s builds the proof once, then runs the project', (name) => {
        // Given - the script of the package
        const held = scriptsOf().get(name);
        const script = typeof held === 'string' ? held : '';

        // Then - the build comes first, once, and the project runs after it
        expect(script.startsWith(BUILD)).toBe(true);
        expect(script.split('vite build').length - 1).toBe(1);
    });
});
