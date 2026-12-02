import { ledger } from '@spwn/test/cases';
import {
    createMachine,
    defineExtension,
    defineProgram,
    defineSeed,
    loadExtensionFolder,
    macos,
    settled,
    ubuntu,
} from '@spwn/test/double';
import type { Folder } from '@spwn/test/double';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { mapTree } from '../../../double/src/case.ts';
import { verifying } from '../../../double/src/ledgers.ts';
import { refusal } from '../../../double/src/proof.ts';
import { verify } from '../../../double/src/verify.ts';
import { packageData } from '../../../systems/own.ts';
import { bells } from './__fixtures__/bells/specs/__setup__/extension.ts';
import { bell } from './__fixtures__/bells/specs/__setup__/programs/bell/program.ts';
import { rung } from './__fixtures__/bells/specs/__setup__/programs/rung.ts';

const data = packageData();
const stale = loadExtensionFolder(
    join(import.meta.dir, '__fixtures__/stale/specs/programs'),
    'stale/specs/programs',
);

function refusedFolder(folder: Folder): string {
    return refusal(() => defineExtension({ folder, programs: [] }));
}

describe('extension', () => {
    afterEach(settled);

    test("an extension's program answers through the slices it declares, held to its own ledgers", () => {
        // Given - an Ubuntu machine with the bells extension's program, which no real run attested
        const machine = createMachine(ubuntu, { data, extensions: [bells] });

        // Then - it rings, reads the package's clock and its own slice, and each answer is counted as unattested
        expect([
            machine.run({ argv: ['bell', 'ring', 'door'] }),
            machine.run({ argv: ['bell', 'rung'] }).stdout,
            machine.read(rung),
            machine.unattested,
        ]).toStrictEqual([
            {
                attested: false,
                exit: 0,
                stderr: '',
                stdout: '2026-11-30T14:02:00Z door\n',
                unproven: false,
            },
            'door\n',
            { bells: ['door'] },
            ['bell ring <name>', 'bell rung'],
        ]);
    });

    test('its cases are answered by its program, and its own pending and unattested lists are what they say', () => {
        // Given - the ledgers of the bells extension, read from the folder its program names
        const read = ledger(bells);

        // Then - every case agrees, every case waits in its pending list, and every answer is a line of its own list
        expect([read.findings, read.pending, read.waiting, read.unattested]).toStrictEqual([
            [],
            ['bell/cases/rings.spec.yaml', 'bell/cases/rung.spec.yaml'],
            ['bell/cases/rings.spec.yaml', 'bell/cases/rung.spec.yaml'],
            read.listed,
        ]);
    });

    test('a case gives a slice the machine holds, in JSON a write takes, or is refused', () => {
        // Given - four cases of the bell: one gives its slice, one a slice nobody declares, one no JSON, one a refused value
        const head =
            'description: given\nenv:\n    - HOME=$WORKDIR\nserve:\n    - given:\n          ';
        const runs =
            '\nruns:\n    - command: rung\n      exit: 0\n      stdout: |\n          gate\n';
        const { findings } = verify(
            mapTree({
                'bell/cases/gone.spec.yaml': `${head}bells/gone: '{}'${runs}`,
                'bell/cases/kept.spec.yaml': `${head}bells/rung: '{"bells":["gate"]}'${runs}`,
                'bell/cases/torn.spec.yaml': `${head}bells/rung: '{"bells":'${runs}`,
                'bell/cases/three.spec.yaml': `${head}bells/rung: '{"bells":3}'${runs}`,
            }),
            verifying([bell]),
            '*/cases/*.spec.yaml',
        );

        // Then - the first agrees, and each other is refused with the slice named
        expect(findings).toStrictEqual([
            'bell/cases/gone.spec.yaml on ubuntu-24.04: given bells/gone: no slice of the machine is named so',
            'bell/cases/three.spec.yaml on ubuntu-24.04: given bells/rung: a value of bells/rung is refused: a slice takes what its check takes, JSON alone',
            'bell/cases/torn.spec.yaml on ubuntu-24.04: given bells/rung: its value is no JSON',
        ]);
    });

    test('a system its program is not on has no such program', () => {
        // Given - a Mac, where the bells extension says its program is not
        const machine = createMachine(macos, { data, extensions: [bells] });

        // Then - the run is refused as a program the system does not have
        expect(refusal(() => machine.run({ argv: ['bell', 'rung'] }))).toBe(
            'macos has no bell: a step runs a program the system has',
        );
    });

    test('ledgers that say a line no case stands behind hold no program', () => {
        // Given - a program held to a folder whose unattested.txt lists its claim, and which holds no case of it
        const knock = defineProgram({
            claims: [{ answer: () => ({ stdout: 'anything\n' }), shape: '' }],
            description: 'A knock that says anything.',
            path: { 'ubuntu-24.04': '/usr/local/bin/knock' },
            program: 'knock',
        });
        const knocks = defineExtension({ folder: stale, programs: [knock] });

        // Then - no machine takes it, and the refusal says what the ledgers and the cases each say
        expect(refusal(() => createMachine(ubuntu, { data, extensions: [knocks] }))).toBe(
            `the ledgers of ${stale.path} are not what its cases say: a claim nobody proved: \`knock\`: add a case that runs it; its unattested.txt says [ubuntu-24.04: knock], and its cases leave [] unattested`,
        );
    });

    test('an extension holds no declared stand-in, and a machine takes a program of ledgers by its extension alone', () => {
        // Given - a declared stand-in handed to an extension, and a program of no declaration handed to a machine alone
        const chime = defineProgram({
            claims: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-MOVE', why: 'a proof of the border' },
            description: 'A chime that rings nothing.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
        });

        // Then - both are refused, each with its reason
        expect([
            refusal(() => defineExtension({ folder: stale, programs: [chime] })),
            refusal(() => createMachine(ubuntu, { data, programs: [bell] })),
        ]).toStrictEqual([
            "`chime` is declared: an extension's programs are held to its ledgers, and a stand-in is handed to a machine's programs",
            '`bell` is neither declared nor held to ledgers: a stand-in says who declared it, and a program held to ledgers comes in by its extension',
        ]);
    });

    test('a folder the package did not read from a path takes no seat: not as an extension, not as the package data', () => {
        // Given - a literal folder with a self-consistent forged row, and the folders each loader read
        const literal: Folder = {
            files: { 'attested/ubuntu-24.04.yaml': '[]\n', 'declared.txt': 'zzprobe\n' },
            path: 'a literal',
        };
        const own = `the folder of an extension, ${literal.path}, was not read by the package: loadExtensionFolder reads it from a path, and a literal, a copy or the package's data is refused`;

        // Then - a literal, the package's data and a copy of an extension's are no extension's folder, a literal extension is held by no machine, and an extension's folder is no package data
        expect([
            refusedFolder(literal),
            refusedFolder({ ...stale, path: literal.path }),
            refusedFolder({ files: data.files, path: literal.path }),
            refusal(() => defineExtension({ folder: data, programs: [] })).startsWith(
                'the folder of an extension, packages/test/systems, was not read',
            ),
            refusal(() =>
                createMachine(ubuntu, {
                    data,
                    extensions: [{ folder: literal, programs: [bell] }],
                }),
            ),
            refusal(() => createMachine(ubuntu, { data: stale })),
        ]).toStrictEqual([
            own,
            own,
            own,
            true,
            own,
            `the data of ${stale.path} was not read by the package: a machine takes the package's data a loader read from a path, and a copy, a spread, a literal or an extension's folder is refused`,
        ]);
    });

    test('a forged folder in a temporary place, or a link to one, is no extension folder: the loader reads the repository alone', () => {
        // Given - a folder shaped as an extension's, written in a temporary place, a link to it, and a link to a folder of the repository that is no extension's
        const place = mkdtempSync(join(tmpdir(), 'forged-'));
        const forged = join(place, 'extensions', 'forged', 'specs', 'programs');
        mkdirSync(forged, { recursive: true });
        writeFileSync(join(forged, 'unattested.txt'), 'ubuntu-24.04: zzprobe\n');
        const linked = join(place, 'linked');
        symlinkSync(forged, linked);
        const here = join(place, 'here');
        symlinkSync(import.meta.dir, here);
        const outside = `it is outside the repository, and an extension's ledgers are files of it, where a diff shows them`;

        // Then - each is refused with the sentence of what it is
        const refused = [forged, linked, here].map((at) =>
            refusal(() => loadExtensionFolder(at, 'forged')),
        );
        const real = realpathSync(forged);
        rmSync(place, { force: true, recursive: true });
        expect(refused).toStrictEqual([
            `loadExtensionFolder refuses ${real}: ${outside}`,
            `loadExtensionFolder refuses ${real}: ${outside}`,
            "loadExtensionFolder refuses packages/test/specs/emulator/extension: an extension's folder is extensions/<name>/specs/programs, or the folder of a fixture of the emulator's own tests",
        ]);
    });

    test('an extension never defines a program the package models', () => {
        // Given - a program named as one of the package's
        const rm = defineProgram({
            claims: [{ answer: () => ({}), shape: '-f <path>' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'An rm of its own.',
            path: { 'ubuntu-24.04': '/usr/bin/rm' },
            program: 'rm',
        });

        // Then - no machine takes it
        expect(refusal(() => createMachine(ubuntu, { data, programs: [rm] }))).toBe(
            '`rm` is a program the emulator models: an extension defines only a program of its own',
        );
    });

    test('an answer that reaches a slice its program does not declare is refused', () => {
        // Given - a declared program that reads the bells' slice without declaring it
        const chime = defineProgram({
            claims: [
                {
                    answer: ({ slice }) => ({ stdout: slice(rung).read().bells.join('') }),
                    shape: '',
                },
            ],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a proof of the border' },
            description: 'A chime that says the bells rung.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
        });
        const machine = createMachine(ubuntu, { data, programs: [chime] });

        // Then - the run is refused, the slice named
        expect(refusal(() => machine.run({ argv: ['chime'] }))).toBe(
            '`chime` reaches the slice bells/rung, which it does not declare: a program declares every slice it reads or writes',
        );
    });

    test('a seed lays the slice of an extension, and a reset lays it again', () => {
        // Given - a machine seeded with a bell already rung, which rings another
        const machine = createMachine(ubuntu, {
            data,
            extensions: [bells],
            seeds: [defineSeed({ slices: { 'bells/rung': { bells: ['gate'] } } })],
        });
        machine.run({ argv: ['bell', 'ring', 'door'] });
        const before = machine.run({ argv: ['bell', 'rung'] }).stdout;
        machine.reset();

        // Then - the seed's bell is there before and after, and the one rung since is gone
        expect([before, machine.run({ argv: ['bell', 'rung'] }).stdout]).toStrictEqual([
            'gate\ndoor\n',
            'gate\n',
        ]);
    });

    test('a seed of a slice no program of the machine declares is refused', () => {
        // Given - a seed of a slice nobody declares

        // Then - the machine is not made
        expect(
            refusal(() =>
                createMachine(ubuntu, {
                    data,
                    seeds: [defineSeed({ slices: { 'bells/rung': { bells: [] } } })],
                }),
            ),
        ).toBe('a seed lays the slice bells/rung, which no program of the machine declares');
    });

    test('a declared program is counted as declared, and needs no ledger', () => {
        // Given - a stand-in declared by the lot that needs it
        const chime = defineProgram({
            claims: [{ answer: () => ({ stdout: 'chime\n' }), shape: 'strike' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a stand-in no system has' },
            description: 'A chime struck.',
            path: { 'ubuntu-24.04': '/usr/local/bin/chime' },
            program: 'chime',
        });
        const machine = createMachine(ubuntu, { data, programs: [chime] });

        // Then - it answers, counted among the declared
        expect([machine.run({ argv: ['chime', 'strike'] }).stdout, machine.declared]).toStrictEqual(
            ['chime\n', ['chime strike']],
        );
    });

    test('a declared program is a line of declared.txt, the list T0-RATCHET caps', () => {
        // Given - a stand-in declared by a proof, which declared.txt does not list
        const zzprobe = defineProgram({
            claims: [{ answer: () => ({}), shape: '' }],
            declared: { at: '2026-12-02', by: 'EMULATE-KIT', why: 'a stand-in nobody listed' },
            description: 'A probe nobody listed.',
            path: { 'ubuntu-24.04': '/usr/local/bin/zzprobe' },
            program: 'zzprobe',
        });

        // Then - no machine takes it
        expect(refusal(() => createMachine(ubuntu, { data, programs: [zzprobe] }))).toBe(
            '`zzprobe` is no line of packages/test/systems/declared.txt: a stand-in a proof declares is listed there',
        );
    });
});
