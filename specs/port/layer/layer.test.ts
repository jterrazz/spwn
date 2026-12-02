import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { facts, judged } from '../__setup__/layer.ts';
import type { Facts } from '../__setup__/layer.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

function lay(root: string, files: Readonly<Record<string, string>>): void {
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
    }
}

// value: a repository of three zones: `core/one`, whose three Go tests are one twinned, one owed and one a row of
// divergences.md drops, and whose call the
// port declares; `core/two`, whose Go test has no twin and whose call the port does not declare, though a recording asks
// it; `core/three`, whose call the port does not declare and a line of untranslated.txt owes.
function repository(): string {
    const root = mkdtempSync(join(tmpdir(), 'port-layer-'));
    folders.push(root);
    lay(root, {
        'app/desktop/specs/pages/engine.json': JSON.stringify([
            { call: 'one.read', input: {}, told: {} },
            { call: 'two.show', input: {}, told: {} },
            { call: 'two.show', input: { x: 1 }, told: {} },
        ]),
        'core/one/__tests__/one.test.ts':
            "test.each([\n    ['a', (1 + 1).toString()],\n])('testAlpha: %s', () => {});\n",
        'core/one/one.go': 'var read = call.Declaration{\n\tName: "one.read",\n}\n',
        'core/two/two.go': 'var show = call.Declaration{\n\tName: "two.show",\n}\n',
        'core/two/two_test.go': 'func TestGamma(t *testing.T) {}\n',
        'core/one/one_test.go':
            'func TestAlpha(t *testing.T) {}\nfunc TestBeta(t *testing.T) {}\nfunc TestDelta(t *testing.T) {}\n',
        'specs/port/divergences.md':
            "## The kernel's port\n\n| Case | The oracle | Now | Asked by | Red |\n| --- | --- | --- | --- | --- |\n| a delta | it writes one | it writes none | a plan row | `core/one/one_test.go` › TestDelta |\n",
        'core/three/three.go': 'var show = call.Declaration{\n\tName: "three.show",\n}\n',
        'specs/port/untranslated.txt':
            'core/one/one_test.go::TestBeta owed by T1-KERNEL: needs the system brick\ncall::three.show owed by T4-THREE: the port does not declare it yet\n',
    });
    return root;
}

function zone(name: string): Facts {
    const found = facts(repository(), name, new Set(['one.read']));
    if (typeof found === 'string') {
        throw new TypeError(found);
    }
    return found;
}

const green = { differential: 0, tests: 0 };
const level = {
    stories: { base: 0, now: 0 },
    untranslated: { base: 1, now: 1 },
};

describe('layer', () => {
    test('a zone whose Go tests are twinned or owed, whose tests are green, whose calls are compared and replay, matches', () => {
        // Given - the zone `core/one`
        const found = zone('core/one');

        // Then - it matches, and says what no machine holds
        const told = judged(found, green, level);
        expect(told.missing).toStrictEqual([]);
        expect(told.lines).toContain('core/one matches');
        expect(told.lines).toContain(
            'not held by a machine: bun test in the macOS VM, the replay of recorded lines (the recordings of app/specs/recorded_test.go are not read), the guards seen red, the reads, typescript check',
        );
    });

    test('a zone with a Go test with no twin, a call the port does not know and a recorded line of it does not match, naming each', () => {
        // Given - the zone `core/two`
        const found = zone('core/two');

        // Then - three things are missing
        const told = judged(found, green, { ...level, untranslated: { base: 0, now: 0 } });
        expect(told.missing).toStrictEqual([
            'core/two/two_test.go::TestGamma has no twin `testGamma` and no line of untranslated.txt',
            'the differential does not compare two.show: the port does not declare it and no line of untranslated.txt owes it',
            '2 recorded lines of two.show ask a call the port does not declare',
        ]);
        expect(told.lines).toContain('core/two does not match');
    });

    test('a call the port does not declare but a line of untranslated.txt owes is not missing', () => {
        // Given - the zone `core/three`, whose one call is owed
        const found = zone('core/three');

        // Then - it matches
        expect(judged(found, green, level).missing).toStrictEqual([]);
    });

    test('a red bun test and a raised ceiling each stop a zone that is otherwise whole', () => {
        // Given - the zone `core/one`, its tests red, its untranslated lines and the stories floor under the base
        const found = zone('core/one');

        // Then - each is named
        const told = judged(
            found,
            { differential: 1, tests: 1 },
            { stories: { base: 9, now: 4 }, untranslated: { base: 0, now: 1 } },
        );
        expect(told.missing).toStrictEqual([
            'bun test of core/one exited 1',
            'the differential exited 1',
            'untranslated.txt holds 1 line of core/one, and 0 at the base: a ceiling is not raised',
            'the stories floor is 4, and 9 at the base: a floor only rises',
        ]);
    });

    test('a zone that is no folder of the repository is refused', () => {
        // Given - a name no folder bears
        const root = repository();

        // Then - a refusal
        expect(facts(root, 'core/none', new Set())).toBe(
            'refused: core/none is no folder of the repository',
        );
    });
});
