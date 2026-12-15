import { describe, expect, test } from 'vitest';

import { pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

// value: what a pipe reads of one document of a call, or that nothing drew it.
function said(call: string, document: unknown): string {
    const view = present(call, document);
    return view === undefined ? 'undrawn' : write(pipe, view);
}

// value: a plan of two steps on This Mac, with the commands its managers run.
const planned = {
    digest: 'b33908733b282f04',
    file: 'proj/Machinefile',
    machine: 'This Mac',
    steps: [
        {
            does: 'install the formula age (1.4.0) for @spwn/age',
            key: 'plugins',
            run: 'env HOMEBREW_NO_AUTO_UPDATE=1 brew install --formula age',
        },
        {
            does: 'restart Dock, so it reads the defaults written',
            key: 'settings',
            run: '/bin/sh -c killall "$1" 2>/dev/null || : sh Dock',
        },
    ],
};

describe('said', () => {
    // invariant: E2E-FIX-B #3: a document no presenter of its own draws is never printed as the JSON of `--json`.
    test('a document with no presenter of its own is drawn key by key, never as JSON', () => {
        // Given - the answer of the doctor and the status of the engine
        const doctor = {
            findings: [{ check: 'install', repair: 'put the folder on PATH', says: 'no program' }],
        };
        const status = { open: true, pid: 40_910, since: '2026-12-15T15:38:24Z', socket: '' };

        // When - each is said to a pipe
        const told = [said('engine.doctor', doctor), said('engine.status', status)];

        // Then - each is fields and tables, a yes said yes, an empty text left out
        expect(told).toStrictEqual([
            'findings\ninstall\tput the folder on PATH\tno program\n',
            'open\tyes\npid\t40910\nsince\t2026-12-15T15:38:24Z\n',
        ]);
    });

    test('an empty list is said empty under its key', () => {
        // Given - a machine with no plugin
        const document = { machine: 'This Mac', plugins: [] };

        // When - it is said to a pipe
        const told = said('plugins.list', document);

        // Then - the list is said empty
        expect(told).toBe('machine\tThis Mac\nplugins\nnone\n');
    });

    // invariant: E2E-FIX-B #15: a plan says what each step does, never the command its manager runs, and ends with the
    // one line that applies it; a plan with nothing to do says so.
    test('a plan says each step by what it does, then the line that applies it', () => {
        // Given - a plan of two steps on This Mac

        // When - it is said to a pipe
        const told = said('machinefile.plan', planned);

        // Then - no command of a manager is said, and the last line applies the plan by its digest on This Mac, named
        expect(told).toBe(
            'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
                'plugins\tinstall the formula age (1.4.0) for @spwn/age\n' +
                'settings\trestart Dock, so it reads the defaults written\n' +
                "apply it: `spwn machinefile apply proj/Machinefile --on 'This Mac' --seen b33908733b282f04 --yes`\n",
        );
    });

    test('a plan on another machine names it, and a plan with no step says nothing is to do', () => {
        // Given - the plan of a file whose name holds a space on Dev Linux, and a plan with no step
        const far = { ...planned, file: 'my file.yaml', machine: 'Dev Linux' };
        const none = { ...planned, steps: [] };

        // When - each is said to a pipe
        const told = [
            said('machinefile.plan', far).split('\n').at(-2),
            said('machinefile.plan', none),
        ];

        // Then - the line names the machine, each word quoted as a shell reads it back; nothing is to do for the other
        expect(told).toStrictEqual([
            "apply it: `spwn machinefile apply 'my file.yaml' --on 'Dev Linux' --seen b33908733b282f04 --yes`",
            'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\nnothing to do: the machine is as the file says\n',
        ]);
    });

    test('a mise pin overridden by the owner is explained with and without another step', () => {
        const says =
            "@fleet/node: /home/admin/.config/mise/config.toml pins node at 24.22.2: his file wins; Spwn's pin node@22 has no effect, so nothing is installed for it";
        const notices = [{ key: 'plugins', says }];
        const header = 'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n';
        expect(said('machinefile.plan', { ...planned, notices, steps: [] })).toBe(
            header + `plugins\t${says}\nno steps to run\n`,
        );
        expect(
            said('machinefile.plan', { ...planned, notices, steps: planned.steps.slice(1) }),
        ).toBe(
            header +
                'settings\trestart Dock, so it reads the defaults written\n' +
                `plugins\t${says}\n` +
                "apply it: `spwn machinefile apply proj/Machinefile --on 'This Mac' --seen b33908733b282f04 --yes`\n",
        );
    });

    // invariant: a person approves a plan knowing which step runs as root and which takes back what Spwn installed.
    test('a plan marks a step that runs as root and a step that takes back', () => {
        // Given - a plan whose first step runs as root and whose second takes back what a key installed
        const [first, second] = planned.steps;
        const marked = {
            ...planned,
            steps: [
                { ...first, root: true },
                { ...second, removes: true },
            ],
        };

        // When - it is said to a pipe
        const told = said('machinefile.plan', marked).split('\n').slice(3, 5);

        // Then - each does cell carries its mark
        expect(told).toStrictEqual([
            'plugins\tinstall the formula age (1.4.0) for @spwn/age (admin)',
            'settings\trestart Dock, so it reads the defaults written (takes back)',
        ]);
    });

    // invariant: the line that applies a plan of a part of the machine's life names that part, so the apply plans what
    // was shown and its digest holds.
    test('a plan of a phase is applied by the line that names its phase', () => {
        // Given - the plan of the boot phase of a file on dev
        const boot = { ...planned, machine: 'dev', phase: 'boot' };

        // When - it is said to a pipe
        const told = said('machinefile.plan', boot).split('\n').at(-2);

        // Then - the line names the machine and the phase
        expect(told).toBe(
            'apply it: `spwn machinefile apply proj/Machinefile --on dev --phase boot --seen b33908733b282f04 --yes`',
        );
    });

    // invariant: E2E-FIX-B #15: an apply says one line per step, the last line its manager wrote, never all of it.
    test('an apply says the last line each manager wrote', () => {
        // Given - an apply whose first step's manager wrote three lines, and whose second wrote none
        const applied = {
            ...planned,
            steps: [
                {
                    does: 'install the cask font-jetbrains-mono',
                    key: 'plugins',
                    output: "==> Installing Cask\n==> Moving Font 'A.ttf'\n🍺  installed!\n",
                },
                { does: 'restart Dock', key: 'settings', output: '' },
            ],
        };

        // When - it is said to a pipe
        const told = said('machinefile.apply', applied);

        // Then - each step is one line
        expect(told).toBe(
            'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
                'plugins\tinstall the cask font-jetbrains-mono\t🍺  installed!\n' +
                'settings\trestart Dock\tdone\n',
        );
    });

    // invariant: E2E-FIX-B #15: an update answers what an apply does, so it says one line per step too, and an update
    // that moves nothing says no step ran.
    test('an update says the last line each manager wrote, and one that moves nothing says so', () => {
        // Given - an update whose step's manager wrote three lines, and one with no step
        const updated = {
            ...planned,
            steps: [
                {
                    does: 'update the formula age to 1.5.0',
                    key: 'plugins',
                    output: '==> Upgrading 1 outdated package:\nage 1.4.0 -> 1.5.0\n==> Pouring age--1.5.0.bottle\n',
                },
            ],
        };
        const still = { ...planned, steps: [] };

        // When - each is said to a pipe
        const told = [said('machinefile.update', updated), said('machinefile.update', still)];

        // Then - the step is one line, never the whole output; the other says no step ran
        expect(told).toStrictEqual([
            'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
                'plugins\tupdate the formula age to 1.5.0\t==> Pouring age--1.5.0.bottle\n',
            'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\nnothing to do: no step ran\n',
        ]);
    });

    // invariant: E2E-FIX-B #24: what a disk holds is said with its unit, in gigabytes to a tenth as the page says it.
    test('what a disk holds and frees is said in gigabytes', () => {
        // Given - the storage of This Mac, a cache sized and a folder not sized, then what a free leaves
        const usage = {
            free: 444_104,
            images: 0,
            machine: 'This Mac',
            rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 907 }],
            unread: [{ folder: '.cache/go-build', why: 'too-slow' }],
            used: 469_217,
        };

        // When - each is said to a pipe
        const told = [
            said('storage.show', usage),
            said('storage.free', { free: 445_011, machine: 'This Mac' }),
        ];

        // Then - every size carries its unit, and why a folder was not sized is said in words, never its code
        expect(told).toStrictEqual([
            'machine\tThis Mac\nused\t458.2 GB\nfree\t433.7 GB\nimages\t0 GB\n' +
                'npm\tnpm cache\t0.9 GB\n.cache/go-build\ttoo slow to size\n',
            'machine\tThis Mac\nfree\t434.6 GB\n',
        ]);
    });

    // invariant: a validation says one sentence per thing a file refuses, the key, what is wrong and the repair, and a
    // file that refuses nothing says so.
    test('a validation says each refusal as one sentence on its row', () => {
        // Given - one file that refuses an unknown key and the whole of another, and a file that refuses nothing
        const validation = {
            files: [
                {
                    file: 'near.yaml',
                    refused: [
                        {
                            place: 'greting',
                            says: 'nothing owns that key',
                            write: 'remove the key',
                        },
                        { place: '', says: 'the file is no YAML', write: 'write it again' },
                    ],
                },
                { file: 'good.yaml', refused: [] },
            ],
            valid: false,
        };

        // When - it is said to a pipe
        const told = said('machinefile.validate', validation);

        // Then - one row per refusal, each a sentence with its repair, and the valid file said valid
        expect(told).toBe(
            'valid\tno\n' +
                'near.yaml\tgreting: nothing owns that key; repair: remove the key\n' +
                'near.yaml\tthe file: the file is no YAML; repair: write it again\n' +
                'good.yaml\tnothing refused\n',
        );
    });

    // invariant: E2E-FIX-B #23: an empty journal says so, and the memory is the sorted text its call promises.
    test('an empty journal says so, and the memory is printed as text', () => {
        // Given - a journal with no line, and a memory of two documents
        const dump = {
            rows: [
                { document: '{"name":"dev"}', key: 'dev', store: 'machine.machines' },
                { document: '{"on":true}', key: 'ports', store: 'machine.extensions' },
            ],
        };

        // When - each is said to a pipe
        const told = [said('journal.show', { damaged: [], lines: [] }), said('memory.dump', dump)];

        // Then - the journal says it is empty; each document is a line, never escaped again
        expect(told).toStrictEqual([
            'the journal holds no line yet\n',
            'machine.machines\tdev\t{"name":"dev"}\nmachine.extensions\tports\t{"on":true}\n',
        ]);
    });
});
