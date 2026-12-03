import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { reported } from '../../../packages/test/route/names.ts';
import { facts, judged, withMac } from '../__setup__/layer.ts';
import type { Facts } from '../__setup__/layer.ts';
import { oracleFile } from '../__setup__/oracle.ts';
import { passed, passedElsewhere } from '../__setup__/report.ts';
import type { Case } from '../__setup__/report.ts';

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

type Ran = {
    readonly assertions: number;
    readonly file: string;
    readonly name: string;
    readonly outcome?: 'failure' | 'skipped';
};

// value: the JUnit report of a `bun test` run as bun writes it: one case each, with its assertions, and a child when it
// failed or was skipped (a todo is skipped).
function junit(ran: readonly Ran[]): string {
    const cases = ran.map((one) => {
        const open = `<testcase name="${one.name}" classname="" time="0" file="${one.file}" line="1" assertions="${String(one.assertions)}"`;
        return one.outcome === undefined
            ? `${open} />`
            : `${open}><${one.outcome} message="x" /></testcase>`;
    });
    return `<?xml version="1.0"?>\n<testsuites name="bun test">\n${cases.join('\n')}\n</testsuites>\n`;
}

// value: a repository of four zones: `core/one`, whose three Go tests are one twinned, one owed and one a row of
// divergences.md drops, and whose call the port declares; `core/two`, whose Go test has no twin and whose call the port
// does not declare, though a recording asks it; `core/three`, whose call the port does not declare and a line of
// untranslated.txt owes; `core/multi`, two bricks whose Go test of the first only the second writes a twin of. A stray
// string that carries a twin's name sits in a file of `core/one`: no file is read for a twin.
function repository(): string {
    const root = mkdtempSync(join(tmpdir(), 'port-layer-'));
    folders.push(root);
    lay(root, {
        'app/desktop/specs/pages/engine.json': JSON.stringify([
            { call: 'one.read', input: {}, told: {} },
            { call: 'two.show', input: {}, told: {} },
            { call: 'two.show', input: { x: 1 }, told: {} },
        ]),
        [oracleFile('app/specs/recorded_test.go')]:
            'const recording = "app/desktop/specs/pages/engine.json"\n\t{call: "one.read", input: `{}`},\n\t{call: "two.show", input: `{}`},\n\t{call: "two.show", input: `{"x":1}`},\n',
        '__legacy__/go/core/four/four_darwin_test.go': 'func TestMac(t *testing.T) {}\n',
        '__legacy__/go/core/four/four_linux_test.go': 'func TestTux(t *testing.T) {}\n',
        '__legacy__/go/core/four/built_test.go':
            '//go:build darwin\n\npackage four\n\nfunc TestBuilt(t *testing.T) {}\n',
        '__legacy__/go/core/multi/a/a_test.go': 'func TestAa(t *testing.T) {}\n',
        '__legacy__/go/core/one/one.go': 'var read = call.Declaration{\n\tName: "one.read",\n}\n',
        '__legacy__/go/core/one/one_test.go':
            'func TestAlpha(t *testing.T) {}\nfunc TestBeta(t *testing.T) {}\nfunc TestDelta(t *testing.T) {}\n',
        '__legacy__/go/core/three/three.go':
            'var show = call.Declaration{\n\tName: "three.show",\n}\n',
        '__legacy__/go/core/two/two.go': 'var show = call.Declaration{\n\tName: "two.show",\n}\n',
        '__legacy__/go/core/two/two_test.go': 'func TestGamma(t *testing.T) {}\n',
        'core/one/__tests__/one.test.ts': "const stray = 'testGamma';\n",
        '__legacy__/go/core/solo/internal/local/local_test.go': 'func TestPlace(t *testing.T) {}\n',
        '__legacy__/go/core/solo/solo_test.go': 'func TestRoot(t *testing.T) {}\n',
        'core/solo/brick.yaml': 'name: solo\n',
        'core/solo/inner/brick.yaml': 'name: inner\n',
        'core/multi/a/brick.yaml': 'name: a\n',
        'core/multi/b/brick.yaml': 'name: b\n',
        'specs/port/compared.txt':
            'one.read compared\n  recorded {"call":"one.read","input":{}}\n  accepted {"call":"one.read","input":{}}\n  refused {"call":"one.read","input":{"undeclared":true}}\nthree.show unknown to the port\n',
        'specs/port/divergences.md':
            "## The kernel's port\n\n| Case | The oracle | Now | Asked by | Red |\n| --- | --- | --- | --- | --- |\n| a delta | it writes one | it writes none | a plan row | `__legacy__/go/core/one/one_test.go` › TestDelta |\n",
        'specs/port/untranslated.txt':
            '__legacy__/go/core/one/one_test.go::TestBeta owed by T1-KERNEL: needs the system brick\ncall::three.show owed by T4-THREE: the port does not declare it yet\n',
    });
    return root;
}

function zone(name: string, ran: readonly Case[] = []): Facts {
    const found = facts(repository(), name, new Set(['one.read']), ran);
    if (typeof found === 'string') {
        throw new TypeError(found);
    }
    return found;
}

const alpha: Case = { assertions: 1, file: 'core/one/__tests__/one.test.ts', name: 'testAlpha: a' };
const green = { differential: 0, replay: 0, tests: 0 };
const level = {
    stories: { base: 0, now: 0 },
    untranslated: { base: 1, now: 1 },
};

describe('layer', () => {
    test('a zone whose Go tests are twinned or owed, whose tests are green, whose calls are declared or owed, matches', () => {
        // Given - the zone `core/one`, its twin of TestAlpha run and passed with an assertion
        const found = zone('core/one', [alpha]);

        // Then - it matches, and says what no machine holds
        const told = judged(found, green, level);
        expect(told.missing).toStrictEqual([]);
        expect(told.lines).toContain('core/one matches');
        expect(told.lines).toContain(
            'held by a machine: the replay of the recordings of __legacy__/go/app/specs/recorded_test.go against the port engine (specs/port/replay), each compared call asked its recorded lines, its built inputs and an input the oracle answered',
        );
        expect(told.lines).toContain(
            'not held by a machine: bun test in the macOS VM, the guards seen red, the reads, typescript check',
        );
    });

    test('a compared call asked no input the oracle answered, or not listed with its lines, stops the zone', () => {
        // Given - the zone `core/one`, its call compared on refusals alone (its built input refused by the oracle, a refusal built, a non-JSON input refused), then missing from compared.txt
        const root = repository();
        lay(root, {
            'specs/port/compared.txt':
                'one.read compared\n  recorded-refusal {"call":"one.read","input":{}}\n  unaccepted {"call":"one.read","input":{"x":"spwn"}}\n  refused {"call":"one.read","input":{"x":"spwn","undeclared":true}}\n',
        });
        const bareOnly = facts(root, 'core/one', new Set(['one.read']), [alpha]);
        lay(root, { 'specs/port/compared.txt': 'one.read unknown to the port\n' });
        const unlisted = facts(root, 'core/one', new Set(['one.read']), [alpha]);
        if (typeof bareOnly === 'string' || typeof unlisted === 'string') {
            throw new TypeError('core/one is a folder of the repository');
        }

        // Then - each is named
        expect([
            judged(bareOnly, green, level).missing,
            judged(unlisted, green, level).missing,
        ]).toStrictEqual([
            [
                'the differential compares one.read on no line the oracle answered: write an accepted input in `specs/port/accepted.txt`, or the call in `specs/port/refused.txt` when no empty home accepts it',
            ],
            [
                'compared.txt does not list one.read as compared with the lines it was asked: run make port-differential ORACLE=record',
            ],
        ]);
    });

    test('a red replay of the recordings stops a zone that compares a call', () => {
        // Given - the zone `core/one`, its replay red, then never run
        const found = zone('core/one', [alpha]);

        // Then - each is named
        expect([
            judged(found, { ...green, replay: 1 }, level).missing,
            judged(found, { ...green, replay: undefined }, level).missing,
        ]).toStrictEqual([
            ['the replay of the recordings exited 1'],
            ['the replay of the recordings exited none: it was not run'],
        ]);
    });

    test('a zone with a Go test with no twin, a call the port does not know and a recorded line of it does not match, naming each', () => {
        // Given - the zone `core/two`, whose stray string in another zone is no twin
        const found = zone('core/two');

        // Then - three things are missing
        const told = judged(found, green, { ...level, untranslated: { base: 0, now: 0 } });
        expect(told.missing).toStrictEqual([
            '__legacy__/go/core/two/two_test.go::TestGamma has no twin `testGamma` that ran and passed in core/two, and no line of untranslated.txt',
            'the differential does not compare two.show: the port does not declare it and no line of untranslated.txt owes it',
            '2 recorded lines of two.show ask a call the port does not declare',
        ]);
        expect(told.lines).toContain('core/two does not match');
    });

    test('a twin that is a todo, a skip, a failure, a stray string, another brick or an empty test is no twin', () => {
        // Given - the reader's probes: a todo, a skip and a failure of the name, a twin in the other brick of a zone, an empty test, and a stray string in a file
        const probes = passed(
            junit([
                {
                    assertions: 0,
                    file: 'core/one/__tests__/one.test.ts',
                    name: 'testAlpha',
                    outcome: 'skipped',
                },
                {
                    assertions: 1,
                    file: 'core/one/__tests__/one.test.ts',
                    name: 'testAlpha',
                    outcome: 'failure',
                },
                { assertions: 0, file: 'core/one/__tests__/one.test.ts', name: 'testDelta' },
                { assertions: 1, file: 'core/multi/b/b.test.ts', name: 'testAa' },
            ]),
            '/repository',
        );

        // Then - only the two that passed are kept, and each zone says which of its Go tests lack a twin that asserted
        expect(
            probes.map((one) => `${one.file} ${one.name} ${String(one.assertions)}`),
        ).toStrictEqual([
            'core/one/__tests__/one.test.ts testDelta 0',
            'core/multi/b/b.test.ts testAa 1',
        ]);
        expect(judged(zone('core/one', probes), green, level).missing).toStrictEqual([
            '__legacy__/go/core/one/one_test.go::TestAlpha has no twin `testAlpha` that ran and passed in core/one, and no line of untranslated.txt',
        ]);
        expect(judged(zone('core/multi', probes), green, level).missing).toStrictEqual([
            '__legacy__/go/core/multi/a/a_test.go::TestAa has no twin `testAa` that ran and passed in core/multi/a, and no line of untranslated.txt',
        ]);
        expect(judged(zone('core/two', probes), green, level).missing[0]).toBe(
            '__legacy__/go/core/two/two_test.go::TestGamma has no twin `testGamma` that ran and passed in core/two, and no line of untranslated.txt',
        );
    });

    test('a twin that passed with no assertion is named as asserting nothing', () => {
        // Given - the zone `core/one`, its twin of TestAlpha an empty test
        const found = zone('core/one', [{ ...alpha, assertions: 0 }]);

        // Then - it is named, and does not match
        expect(judged(found, green, level).missing).toStrictEqual([
            '__legacy__/go/core/one/one_test.go::TestAlpha has a twin `testAlpha` that asserts nothing',
        ]);
    });

    test('a call the port does not declare but a line of untranslated.txt owes is not missing', () => {
        // Given - the zone `core/three`, whose one call is owed
        const found = zone('core/three');

        // Then - it matches
        expect(judged(found, green, level).missing).toStrictEqual([]);
    });

    test('a red bun test and a raised ceiling each stop a zone that is otherwise whole', () => {
        // Given - the zone `core/one`, its tests red, its untranslated lines and the stories floor under the base
        const found = zone('core/one', [alpha]);

        // Then - each is named
        const told = judged(
            found,
            { differential: 1, replay: 0, tests: 1 },
            { stories: { base: 9, now: 4 }, untranslated: { base: 0, now: 1 } },
        );
        expect(told.missing).toStrictEqual([
            'bun test of core/one exited 1',
            'the differential exited 1',
            'untranslated.txt holds 1 line of core/one, and 0 at the base: a ceiling is not raised',
            'the stories floor is 4, and 9 at the base: a floor only rises',
        ]);
    });

    test('a Go test of one system alone is twinned by its twin passed on that system: macOS in the report of the macOS VM, Linux in this one', () => {
        // Given - the zone `core/four`, two Go tests of macOS alone, one of Linux alone, a report of each system
        const root = repository();
        const file = 'core/four/__tests__/four.test.ts';
        const here = passed(
            junit([
                { assertions: 1, file: `${root}/${file}`, name: 'testTux: here' },
                { assertions: 1, file: `${root}/${file}`, name: 'testMac: not here' },
            ]),
            root,
        );
        const onMac = passedElsewhere(
            junit([
                { assertions: 1, file: `/Users/vm/clone/${file}`, name: 'testMac: there' },
                { assertions: 1, file: `/Users/vm/clone/${file}`, name: 'testBuilt' },
            ]),
            'core/four',
        );
        const found = facts(root, 'core/four', new Set(), here);
        if (typeof found === 'string') {
            throw new TypeError(found);
        }

        // When - it is judged with the macOS report, without it, and with a macOS report that lacks a twin
        const both = judged(withMac(found, onMac), green, level).missing;
        const linuxOnly = judged(found, green, level).missing;
        const lacking = judged(withMac(found, onMac.slice(1)), green, level).missing;

        // Then - each Go test of macOS alone counts its macOS twin alone, and says what is missing
        expect(both).toStrictEqual([]);
        expect(linuxOnly.toSorted()).toStrictEqual([
            '__legacy__/go/core/four/built_test.go::TestBuilt runs on macOS alone, and no report of the macOS VM was given (make port-layer MACOS=<report>)',
            '__legacy__/go/core/four/four_darwin_test.go::TestMac runs on macOS alone, and no report of the macOS VM was given (make port-layer MACOS=<report>)',
        ]);
        expect(lacking).toStrictEqual([
            '__legacy__/go/core/four/four_darwin_test.go::TestMac has no twin `testMac` that ran and passed in core/four on macOS, and no line of untranslated.txt',
        ]);
    });

    test('a test the router ran in a cell and passed is a twin that passed, beside the tests of bun test', () => {
        // Given - the zone `core/one`, its twin of TestAlpha run by the router in a cell, one cell's report beside bun's
        const root = repository();
        const file = 'core/one/__tests__/one.test.ts';
        const cell = `<testsuites><testsuite name="${file}"><testcase name="testAlpha: a" assertions="2" /></testsuite></testsuites>`;
        const plain = junit([
            { assertions: 1, file: `${root}/core/one/__tests__/two.test.ts`, name: 'other' },
        ]);
        const found = facts(
            root,
            'core/one',
            new Set(['one.read']),
            passed(`${plain}\n${reported(file, 'testAlpha: a', cell)}`, root),
        );
        if (typeof found === 'string') {
            throw new TypeError(found);
        }

        // Then - the cell's test is counted with its assertions, and the zone matches
        expect(found.passed).toContainEqual({ assertions: 2, file, name: 'testAlpha: a' });
        expect(judged(found, green, level).missing).toStrictEqual([]);
    });

    test('a twin under the specs of the same brick counts, though the Go test stands in another folder of it', () => {
        // Given - the zone `core/solo`, one brick whose Go tests stand in its root and in internal/, and whose twins are under specs/
        const here = passed(
            junit([
                { assertions: 1, file: 'core/solo/specs/terminal/place.test.ts', name: 'testPlace' },
                { assertions: 1, file: 'core/solo/specs/root.test.ts', name: 'testRoot: x' },
            ]),
            '/repository',
        );

        // Then - both Go tests are twinned
        expect(judged(zone('core/solo', here), green, level).missing).toStrictEqual([]);
    });

    test('a twin in a sibling brick does not count', () => {
        // Given - the zone `core/solo`, the twin of TestRoot passed in the brick `inner` beside it
        const there = passed(
            junit([
                { assertions: 1, file: 'core/solo/specs/place.test.ts', name: 'testPlace' },
                { assertions: 1, file: 'core/solo/inner/specs/root.test.ts', name: 'testRoot' },
            ]),
            '/repository',
        );

        // Then - TestRoot is missing, in brick `core/solo`
        expect(judged(zone('core/solo', there), green, level).missing).toStrictEqual([
            '__legacy__/go/core/solo/solo_test.go::TestRoot has no twin `testRoot` that ran and passed in core/solo, and no line of untranslated.txt',
        ]);
    });

    test('two twins of one Go name in a brick are refused', () => {
        // Given - the zone `core/solo`, TestPlace twinned twice by the same name in its brick
        const twice = passed(
            junit([
                { assertions: 1, file: 'core/solo/specs/one.test.ts', name: 'testPlace' },
                { assertions: 1, file: 'core/solo/specs/two.test.ts', name: 'testPlace' },
                { assertions: 1, file: 'core/solo/specs/root.test.ts', name: 'testRoot' },
            ]),
            '/repository',
        );

        // Then - the Go name is refused for having two twins
        expect(judged(zone('core/solo', twice), green, level).missing).toStrictEqual([
            '__legacy__/go/core/solo/internal/local/local_test.go::TestPlace has 2 twins `testPlace` in core/solo: a Go name has one twin',
        ]);
    });

    test('a zone that is no folder of the repository is refused', () => {
        // Given - a name no folder bears
        const root = repository();

        // Then - a refusal
        expect(facts(root, 'core/none', new Set(), [])).toBe(
            'refused: core/none is no folder of the repository',
        );
    });
});
