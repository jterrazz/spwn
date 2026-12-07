import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { oracleFile } from '../../__setup__/oracle.ts';
import { facts, judged } from '../__setup__/layer.ts';
import { passed } from '../__setup__/report.ts';
import type { Case } from '../__setup__/report.ts';
import { junit, lay } from './__setup__/junit.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const green = { differential: 0, replay: 0, tests: 0 };
const level = { stories: { base: 0, now: 0 }, untranslated: { base: 0, now: 0 } };

// value: the missing lines of the zone `core/solo`, one brick whose Go tests stand in its root (TestRoot) and in
// internal/ (TestPlace), beside a brick `inner` of its own, given the tests of the TypeScript that ran and passed.
function missing(
    ran: readonly Case[],
    more: Readonly<Record<string, string>> = {},
): readonly string[] {
    const root = mkdtempSync(join(tmpdir(), 'port-bricks-'));
    folders.push(root);
    lay(root, {
        ...more,
        '__legacy__/go/core/solo/internal/local/local_test.go': 'func TestPlace(t *testing.T) {}\n',
        '__legacy__/go/core/solo/solo_test.go': 'func TestRoot(t *testing.T) {}\n',
        'app/desktop/specs/pages/engine.json': '[]',
        [oracleFile('app/specs/recorded_test.go')]:
            'const recording = "app/desktop/specs/pages/engine.json"\n',
        'core/solo/brick.yaml': 'name: solo\n',
        'core/solo/inner/brick.yaml': 'name: inner\n',
    });
    const found = facts(root, 'core/solo', new Set(), ran);
    if (typeof found === 'string') {
        throw new TypeError(found);
    }
    return judged(found, green, level).missing;
}

const cases = (...ran: readonly { file: string; name: string }[]): readonly Case[] =>
    passed(junit(ran.map((one) => ({ ...one, assertions: 1 }))), '/repository');

describe('bricks', () => {
    test('a twin under the specs of the same brick counts, though the Go test stands in another folder of it', () => {
        // Given - twins under specs/ of the brick
        const here = cases(
            { file: 'core/solo/specs/terminal/place.test.ts', name: 'testPlace' },
            { file: 'core/solo/specs/root.test.ts', name: 'testRoot: x' },
        );

        // Then - both Go tests are twinned
        expect(missing(here)).toStrictEqual([]);
    });

    test('a twin in a sibling brick does not count', () => {
        // Given - the twin of TestRoot passed in the brick `inner` beside it
        const there = cases(
            { file: 'core/solo/specs/place.test.ts', name: 'testPlace' },
            { file: 'core/solo/inner/specs/root.test.ts', name: 'testRoot' },
        );

        // Then - TestRoot is missing, in brick `core/solo`
        expect(missing(there)).toStrictEqual([
            '__legacy__/go/core/solo/solo_test.go::TestRoot has no twin `testRoot` that ran and passed in core/solo, and no line of untranslated.txt',
        ]);
    });

    test('two twins of one Go name in a brick are refused', () => {
        // Given - TestPlace twinned twice by the same name in its brick
        const twice = cases(
            { file: 'core/solo/specs/one.test.ts', name: 'testPlace' },
            { file: 'core/solo/specs/two.test.ts', name: 'testPlace' },
            { file: 'core/solo/specs/root.test.ts', name: 'testRoot' },
        );

        // Then - the Go name is refused for having two twins
        expect(missing(twice)).toStrictEqual([
            '__legacy__/go/core/solo/internal/local/local_test.go::TestPlace has 2 twins `testPlace` in core/solo: a Go name has one twin',
        ]);
    });

    test('two Go tests of one name in a brick are refused, since one twin cannot satisfy both', () => {
        // Given - TestPlace stands in two folders of the brick, and one twin of it passed
        const once = cases(
            { file: 'core/solo/specs/place.test.ts', name: 'testPlace' },
            { file: 'core/solo/specs/root.test.ts', name: 'testRoot' },
        );
        const other = {
            '__legacy__/go/core/solo/internal/other/other_test.go':
                'func TestPlace(t *testing.T) {}\n',
        };

        // Then - each of the two names the other
        expect(missing(once, other).toSorted()).toStrictEqual([
            '__legacy__/go/core/solo/internal/local/local_test.go::TestPlace has the name of another Go test of core/solo, __legacy__/go/core/solo/internal/other/other_test.go: one twin cannot satisfy both',
            '__legacy__/go/core/solo/internal/other/other_test.go::TestPlace has the name of another Go test of core/solo, __legacy__/go/core/solo/internal/local/local_test.go: one twin cannot satisfy both',
        ]);
    });
});
