import { defineProgram, settled } from '@spwn/emulate';

import { reference } from '../../src/reference.ts';
import { documented, generated, held, stale } from '../__setup__/reference.ts';

const index = 'docs/reference/emulator/README.md';
const bellsPage =
    'emulate/specs/emulator/extension/__fixtures__/bells/specs/programs/README.md';

function page(path: string): string {
    return generated()[path] ?? '';
}

describe('docs', () => {
    afterEach(settled);

    test('every page of the reference is what the generator writes now', () => {
        // Given - every page the generator writes, and the pages the repository holds

        // Then - none is missing, none differs, none is held that nothing makes
        expect(stale(generated(), held())).toStrictEqual([]);
    });

    test('a case added without its page is stale, whether its program has a page or not', () => {
        // Given - the package's data with a case more for rm, and one for a program with no page
        const { data } = documented();
        const added = {
            ...data,
            files: {
                ...data.files,
                'programs/rm/cases/zz-added.spec.yaml':
                    'description: a case nobody generated\nenv:\n    - HOME=$WORKDIR\nruns:\n    - command: -f zz\n      exit: 0\n',
                'programs/zzprobe/cases/zz-first.spec.yaml':
                    'description: the first case of a program\nruns:\n    - command: zz\n      exit: 0\n',
            },
        };

        // Then - the page of rm differs, and the page of the new program is missing
        expect(
            stale(reference({ ...documented(), data: added }), held()).filter((line) =>
                line.includes('zz') || line.includes('/rm.md') || line.includes('README'),
            ),
        ).toStrictEqual([
            'docs/reference/emulator/README.md: differs',
            'docs/reference/emulator/programs/rm.md: differs',
            'docs/reference/emulator/programs/zzprobe.md: missing',
        ]);
    });

    test('a page no case, program or slice makes is stale', () => {
        // Given - the pages the repository holds, and a page more under the same folder
        const kept = { ...held(), 'docs/reference/emulator/programs/gone.md': '# gone\n' };

        // Then - it is named
        expect(stale(generated(), kept)).toStrictEqual([
            'docs/reference/emulator/programs/gone.md: no case, program or slice makes it',
        ]);
    });

    test('the generator writes the same pages twice', () => {
        // Given - two runs of the generator on the same data

        // Then - they write the same bytes
        expect(reference(documented())).toStrictEqual(reference(documented()));
    });

    test('one page for each program, one for each slice, an index, and an extension page', () => {
        // Given - the pages the generator writes
        const paths = Object.keys(generated());

        // Then - 34 programs (33 models and the sudo of a run as root), the 6 slices, the index and the bells' page
        expect([
            paths.filter((path) => path.startsWith('docs/reference/emulator/programs/')).length,
            paths.filter((path) => path.startsWith('docs/reference/emulator/slices/')).length,
            paths.includes(index),
            paths.includes(bellsPage),
            paths.length,
        ]).toStrictEqual([34, 6, true, true, 42]);
    });

    test("a program's page says each case's ground, command and answer, and who attested it, when", () => {
        // Given - the page of apt-get, one of whose cases a real run attested on Ubuntu
        const text = page('docs/reference/emulator/programs/apt-get.md');

        // Then - it says the claim, the command and its answer, and the row that attested it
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

        // Then - its program, its cases, its slice and their status are there
        expect([
            text.includes('## bell\n'),
            text.includes('#### rung\n'),
            text.includes('Starts from the slices `bells/rung` as `{"bells":["door","hall"]}`.'),
            text.includes('- ubuntu-24.04: pending, no real run attested it'),
            text.includes('### bells/rung\n'),
        ]).toStrictEqual([true, true, true, true, true]);
    });

    test('a slice page says which programs declare it', () => {
        // Given - the page of the clock, which date declares
        const text = page('docs/reference/emulator/slices/clock.md');

        // Then - it names date and starts from the first moment
        expect([text.includes('[date](../programs/date.md)'), text.includes('"moment"')]).toStrictEqual(
            [true, true],
        );
    });

    test('a stand-in declared is named in the index, by whom and when', () => {
        // Given - a stand-in a proof declared
        const probe = defineProgram({
            claims: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-DOCS', why: 'a stand-in no system has' },
            description: 'A probe no system has.',
            path: { 'ubuntu-24.04': '/usr/local/bin/probe' },
            program: 'probe',
        });

        // Then - the index lists it with its declaration
        expect(
            reference({ ...documented(), declared: [probe] })[index]?.includes(
                '`probe`, by EMULATE-DOCS on 2026-12-02: a stand-in no system has',
            ),
        ).toBe(true);
    });
});
