import {
    createMachine,
    defineProgram,
    defineSeed,
    macos,
    settled,
    ubuntu,
} from '@spwn/specs/systems';
import { ledger } from '@spwn/specs/systems/cases';
import { join } from 'node:path';

import { mapTree } from '../__setup__/case.ts';
import { verifying } from '../__setup__/ledgers.ts';
import { refusal } from '../__setup__/proof.ts';
import { verify } from '../__setup__/verify.ts';
import { bell } from './__fixtures__/bells/specs/__setup__/programs/bell/program.ts';
import { rung } from './__fixtures__/bells/specs/__setup__/programs/rung.ts';

const stale = join(import.meta.dir, '__fixtures__/stale/specs/programs');

describe('extension', () => {
    afterEach(settled);

    test("an extension's program answers through the slices it declares, held to its own ledgers", () => {
        // Given - an Ubuntu machine with the bells extension's program, which no real run attested
        const machine = createMachine(ubuntu, { programs: [bell] });

        // Then - it rings, reads the package's clock and its own slice, and each answer is counted as unattested
        expect([
            machine.run(['bell', 'ring', 'door']),
            machine.run(['bell', 'rung']).stdout,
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
        const read = ledger([bell]);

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
        const machine = createMachine(macos, { programs: [bell] });

        // Then - the run is refused as a program the system does not have
        expect(refusal(() => machine.run(['bell', 'rung']))).toBe(
            'macos has no bell: a step runs a program the system has',
        );
    });

    test('ledgers that say a line no case stands behind hold no program', () => {
        // Given - a program held to a folder whose unattested.txt lists its claim, and which holds no case of it
        const knock = defineProgram({
            claims: [{ answer: () => ({ stdout: 'anything\n' }), shape: '' }],
            description: 'A knock that says anything.',
            ledgers: stale,
            path: { 'ubuntu-24.04': '/usr/local/bin/knock' },
            program: 'knock',
        });

        // Then - no machine takes it, and the refusal says what the ledgers and the cases each say
        expect(refusal(() => createMachine(ubuntu, { programs: [knock] }))).toBe(
            `the ledgers of ${stale} are not what its cases say: a claim nobody proved: \`knock\`: add a case that runs it; its unattested.txt says [ubuntu-24.04: knock], and its cases leave [] unattested`,
        );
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
        expect(refusal(() => createMachine(ubuntu, { programs: [rm] }))).toBe(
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
        const machine = createMachine(ubuntu, { programs: [chime] });

        // Then - the run is refused, the slice named
        expect(refusal(() => machine.run(['chime']))).toBe(
            '`chime` reaches the slice bells/rung, which it does not declare: a program declares every slice it reads or writes',
        );
    });

    test('a seed lays the slice of an extension, and a reset lays it again', () => {
        // Given - a machine seeded with a bell already rung, which rings another
        const machine = createMachine(ubuntu, {
            programs: [bell],
            seeds: [defineSeed({ slices: { 'bells/rung': { bells: ['gate'] } } })],
        });
        machine.run(['bell', 'ring', 'door']);
        const before = machine.run(['bell', 'rung']).stdout;
        machine.reset();

        // Then - the seed's bell is there before and after, and the one rung since is gone
        expect([before, machine.run(['bell', 'rung']).stdout]).toStrictEqual([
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
        const machine = createMachine(ubuntu, { programs: [chime] });

        // Then - it answers, counted among the declared
        expect([machine.run(['chime', 'strike']).stdout, machine.declared]).toStrictEqual([
            'chime\n',
            ['chime strike'],
        ]);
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
        expect(refusal(() => createMachine(ubuntu, { programs: [zzprobe] }))).toBe(
            '`zzprobe` is no line of specs/systems/declared.txt: a stand-in a proof declares is listed there',
        );
    });
});
