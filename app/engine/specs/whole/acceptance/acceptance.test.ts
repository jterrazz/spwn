import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../../../', import.meta.url));

// value: the identifier of an app bundle as a sentence writes one, between backticks.
const identifier = /`(?<named>com(?:\.[a-z0-9-]+){2,})`/gu;

describe('acceptance', () => {
    // invariant: the case owed in `specs/acceptance` names Spwn Next by the identifier its bundle declares, read from
    // the bundle's own configuration, and every identifier of Spwn it writes is that one: a name typed by hand is red.
    test('testThePendingCaseNamesSpwnNextByItsBundle: every identifier of Spwn the page writes is the one its bundle declares', () => {
        // Given - the identifier the bundle declares, and the page of the pending cases
        const bundle: unknown = JSON.parse(
            readFileSync(join(tree, 'app/desktop/native/tauri.conf.json'), 'utf8'),
        );
        const declared =
            typeof bundle === 'object' && bundle !== null && 'identifier' in bundle
                ? String(bundle.identifier)
                : '';
        const page = readFileSync(join(tree, 'specs/acceptance/README.md'), 'utf8');

        // When - every identifier of Spwn the page writes is read
        const named = [...page.matchAll(identifier)]
            .map((found) => found.groups?.['named'] ?? '')
            .filter((one) => one.includes('spwn'));

        // Then - the bundle declares one, the page names it, and names no other of Spwn
        expect(declared).not.toBe('');
        expect(named).toContain(declared);
        expect(named.filter((one) => one !== declared)).toStrictEqual([]);
    });
});
