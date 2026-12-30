import { defineProgram, settled } from '@spwn/test/double';

import { reference } from '../../../double/src/reference.ts';
import { documented, generated, held, stale } from '../../__setup__/reference.ts';

const folder = 'packages/test/docs/reference';
const index = `${folder}/README.md`;
const bellsPage =
    'packages/test/specs/emulator/extension/__fixtures__/bells/specs/programs/README.md';

function page(path: string): string {
    return generated()[path] ?? '';
}

function staleWith(files: Readonly<Record<string, string>>): string[] {
    const { data } = documented();
    const made = reference({
        ...documented(),
        data: { ...data, files: { ...data.files, ...files } },
    });
    return stale(made, held()).filter((line) => /zz|\/rm\.md|README/u.test(line));
}

describe('docs', () => {
    afterEach(settled);

    test('every page of the reference is what the generator writes now', () => {
        // Given - every page the generator writes, and the pages the repository holds

        // Then - none is missing, none differs, none is held that nothing makes
        expect(stale(generated(), held())).toStrictEqual([]);
    });

    test('a case added without its page is stale, whether its program has a page or not', () => {
        // Given - a case more for rm, and a case for a program with no page
        const lines = staleWith({
            'programs/rm/cases/zz-added.spec.yaml':
                'description: a case nobody generated\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: -f zz\n      exit: 0\n',
            'programs/zzprobe/cases/zz-first.spec.yaml':
                'description: the first case of a program\nruns:\n    - command: zz\n      exit: 0\n',
        });

        // Then - the page of rm differs, and the page of the new program is missing
        expect(lines).toStrictEqual([
            `${folder}/README.md: differs`,
            `${folder}/programs/rm.md: differs`,
            `${folder}/programs/zzprobe.md: missing`,
        ]);
    });

    test('a page no case, program or state makes is stale', () => {
        // Given - the pages the repository holds, and a page more under the same folder
        const kept = { ...held(), [`${folder}/programs/gone.md`]: '# gone\n' };

        // Then - it is named
        expect(stale(generated(), kept)).toStrictEqual([
            `${folder}/programs/gone.md: no case, program or state makes it`,
        ]);
    });

    test('a different file enumeration produces the same published pages', () => {
        // Given - the checked-in pages and their inputs listed in reverse order
        const kept = held();
        const input = documented();
        const files = Object.fromEntries(Object.entries(input.data.files).toReversed());

        // When - regenerate from that listing
        const pages = reference({ ...input, data: { ...input.data, files } });

        // Then - every page keeps its path and its reviewed bytes
        expect(kept).toStrictEqual(pages);
    });

    test('one page for each program, one for each state, an index, and an extension page', () => {
        // Given - the pages the generator writes
        const paths = Object.keys(generated());

        // Then - 34 programs (33 doubles and the sudo of a run as root), the 6 states, the index and the bells' page
        expect([
            paths.filter((path) => path.startsWith(`${folder}/programs/`)).length,
            paths.filter((path) => path.startsWith(`${folder}/states/`)).length,
            paths.includes(index),
            paths.includes(bellsPage),
            paths.length,
        ]).toStrictEqual([34, 8, true, true, 44]);
    });

    test("a program's page says each case's ground, command and answer, and who attested it, when", () => {
        // Given - the page of apt-get, one of whose cases a real run attested on Ubuntu
        const text = page(`${folder}/programs/apt-get.md`);

        // Then - it says the scenario, the command and its answer, and the row that attested it
        expect([
            text.includes('# apt-get\n'),
            text.includes('Run 1: `apt-get install'),
            text.includes('which answers exit '),
            text.includes(
                '- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, apt 2.8.3 (arm64), at 2026-12-01T01:23:40Z',
            ),
        ]).toStrictEqual([true, true, true, true]);
    });

    test("an extension's cases appear under the extension, pending until a real run attests them", () => {
        // Given - the page of the bells extension, whose cases no real run attested
        const text = page(bellsPage);

        // Then - its program, its cases, its state and their status are there
        expect([
            text.includes('## bell\n'),
            text.includes('#### rung\n'),
            text.includes('Starts from the states `bells/rung` as `{"bells":["door","hall"]}`.'),
            text.includes('- ubuntu-24.04: pending, no real run attested it'),
            text.includes('### bells/rung\n'),
        ]).toStrictEqual([true, true, true, true, true]);
    });

    test('a state page says which programs declare it', () => {
        // Given - the page of the clock, which date declares
        const text = page(`${folder}/states/clock.md`);

        // Then - it names date and starts from the first moment
        expect([
            text.includes('[date](../programs/date.md)'),
            text.includes('"moment"'),
        ]).toStrictEqual([true, true]);
    });

    test('an attested row with no version leaves the field out, never an empty one', () => {
        // Given - every page the generator writes, some of whose rows say no version
        const texts = Object.values(generated());

        // Then - no line holds an empty field between two commas
        expect(texts.filter((text) => text.includes(', , '))).toStrictEqual([]);
    });

    test('each count of the index says what it counts, a case once or a case on a system', () => {
        // Given - the index
        const text = page(index);

        // Then - pending.txt counts cases once, and the systems count each case on each system it runs
        expect([
            text.includes(
                'each counted once, that no real run attested on some system that runs it',
            ),
            text.includes(' pending on it, '),
        ]).toStrictEqual([true, true]);
    });

    test('a stand-in declared is named in the index, by whom and when', () => {
        // Given - a stand-in a proof declared
        const probe = defineProgram({
            scenarios: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-DOCS', why: 'a stand-in no system has' },
            description: 'A probe no system has.',
            path: { 'ubuntu-24.04': '/usr/local/bin/probe' },
            program: 'probe',
        });
        const made = reference({ ...documented(), declared: [probe] });

        // Then - the index lists it with its declaration
        expect(
            made[index]?.includes(
                '`probe`, by EMULATE-DOCS on 2026-12-02: a stand-in no system has',
            ),
        ).toBe(true);
    });
});
