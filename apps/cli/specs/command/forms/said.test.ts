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

// invariant: a document no presenter of its own draws is never printed as the JSON of `--json`.
function genericFields(): void {
    // Given - a doctor report and an engine status without dedicated terminal layouts
    const doctor = {
        findings: [{ check: 'install', repair: 'put the folder on PATH', says: 'no program' }],
    };
    const status = { open: true, pid: 40_910, since: '2026-12-15T15:38:24Z', socket: '' };

    const told = [said('engine.doctor', doctor), said('engine.status', status)];

    // Then - both documents print their fields in readable order
    expect(told).toStrictEqual([
        'findings\ninstall\tput the folder on PATH\tno program\n',
        'open\tyes\npid\t40910\nsince\t2026-12-15T15:38:24Z\n',
    ]);
}

// invariant: what a file lets its machines do is read in the terminal, with the file that says it.
function givenByAFile(): void {
    // Given - a Machinefile with a scope, which protects its machines
    const document = {
        file: '@yours/web-app',
        protected: { from: '@yours/web-app', value: true },
        scopes: { from: '@yours/base', names: ['machines:manage'] },
    };

    const told = said('machinefile.show', document);

    // Then - each is a line of its own
    expect(told).toBe(
        'file\t@yours/web-app\nprotected\tfrom @yours/web-app; value yes\n' +
            'scopes\tfrom @yours/base; names machines:manage\n',
    );
}

function emptyList(): void {
    // Given - This Mac has no plugins
    const document = { machine: 'This Mac', plugins: [] };

    const told = said('plugins.list', document);

    // Then - the plugins heading is followed by an explicit empty result
    expect(told).toBe('machine\tThis Mac\nplugins\nnone\n');
}

// invariant: a plan says what each step does, never the command its manager runs, and ends with the one line that
// applies it; a plan with nothing to do says so.
function planSteps(): void {
    // Given - a reviewed plan installs age and restarts the Dock
    const told = said('machinefile.plan', planned);

    // Then - the terminal lists both effects and an apply command pinned to that review
    expect(told).toBe(
        'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
            'plugins\tinstall the formula age (1.4.0) for @spwn/age\n' +
            'settings\trestart Dock, so it reads the defaults written\n' +
            "apply it: `spwn machinefile apply proj/Machinefile --on 'This Mac' --seen b33908733b282f04 --yes`\n",
    );
}

function emptyPlan(): void {
    // Given - a filename and a machine name with spaces, and a second plan with no changes
    const far = { ...planned, file: 'my file.yaml', machine: 'Dev Linux' };
    const none = { ...planned, steps: [] };

    const told = [said('machinefile.plan', far).split('\n').at(-2), said('machinefile.plan', none)];

    // Then - the command quotes both names and the empty plan offers no apply command
    expect(told).toStrictEqual([
        "apply it: `spwn machinefile apply 'my file.yaml' --on 'Dev Linux' --seen b33908733b282f04 --yes`",
        'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\nnothing to do: the machine is as the file says\n',
    ]);
}

function overriddenPin(): void {
    // Given - the owner overrides a mise pin
    const says =
        "@fleet/node: /home/admin/.config/mise/config.toml pins node at 24.22.2: his file wins; Spwn's pin node@22 has no effect, so nothing is installed for it";
    const notices = [{ key: 'plugins', says }];
    const header = 'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n';

    // Then - the notice survives whether or not a step remains
    expect(said('machinefile.plan', { ...planned, notices, steps: [] })).toBe(
        `${header}plugins\t${says}\nno steps to run\n`,
    );
    expect(said('machinefile.plan', { ...planned, notices, steps: planned.steps.slice(1) })).toBe(
        `${header}settings\trestart Dock, so it reads the defaults written\n` +
            `plugins\t${says}\n` +
            `apply it: \`spwn machinefile apply proj/Machinefile --on 'This Mac' --seen b33908733b282f04 --yes\`\n`,
    );
}

// invariant: a person approves a plan knowing which step runs as root and which takes back what Spwn installed.
function stepMarks(): void {
    // Given - an install requires root and the second step takes back a setting
    const [first, second] = planned.steps;
    const marked = {
        ...planned,
        steps: [
            { ...first, root: true },
            { ...second, removes: true },
        ],
    };

    const told = said('machinefile.plan', marked).split('\n').slice(3, 5);

    // Then - admin and removal warnings stay on their respective steps
    expect(told).toStrictEqual([
        'plugins\tinstall the formula age (1.4.0) for @spwn/age (admin)',
        'settings\trestart Dock, so it reads the defaults written (takes back)',
    ]);
}

// invariant: the line that applies a plan of a part of the machine's life names that part, so the apply plans what
// was shown and its digest holds.
function planPhase(): void {
    // Given - only the boot phase was reviewed on dev
    const boot = { ...planned, machine: 'dev', phase: 'boot' };

    const told = said('machinefile.plan', boot).split('\n').at(-2);

    // Then - the suggested apply command carries the same phase, machine and review
    expect(told).toBe(
        'apply it: `spwn machinefile apply proj/Machinefile --on dev --phase boot --seen b33908733b282f04 --yes`',
    );
}

// invariant: an apply says one line per step, the last line its manager wrote, never all of it.
function appliedSteps(): void {
    // Given - a multiline font install and a silent Dock restart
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

    const told = said('machinefile.apply', applied);

    // Then - the install keeps its final line and the restart says it finished
    expect(told).toBe(
        'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
            'plugins\tinstall the cask font-jetbrains-mono\t🍺  installed!\n' +
            'settings\trestart Dock\tdone\n',
    );
}

// invariant: an update answers what an apply does, so it says one line per step too, and an update that moves nothing
// says no step ran.
function updatedSteps(): void {
    // Given - one update pours age and another has no work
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

    const told = [said('machinefile.update', updated), said('machinefile.update', still)];

    // Then - the final manager line appears only for the update that ran
    expect(told).toStrictEqual([
        'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\n' +
            'plugins\tupdate the formula age to 1.5.0\t==> Pouring age--1.5.0.bottle\n',
        'machine\tThis Mac\nfile\tproj/Machinefile\nplan\tb33908733b282f04\nnothing to do: no step ran\n',
    ]);
}

// invariant: what a disk holds is said with its unit, in gigabytes to a tenth as the page says it.
function diskUnits(): void {
    // Given - a reclaimable npm cache and two folders whose sizes are unknown
    const usage = {
        free: 444_104,
        images: 0,
        machine: 'This Mac',
        rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 907 }],
        unread: [
            { folder: '.cache/go-build', why: 'too-slow' },
            { folder: 'Library/Developer/Xcode/DerivedData', why: 'unreadable' },
        ],
        used: 469_217,
    };

    // When - report disk use and the free space after cleanup
    const told = [
        said('storage.show', usage),
        said('storage.free', { free: 445_011, machine: 'This Mac' }),
    ];

    // Then - sizes round to tenths of a gigabyte and the two unread folders keep distinct reasons
    expect(told).toStrictEqual([
        'machine\tThis Mac\nused\t458.2 GB\nfree\t433.7 GB\nimages\t0 GB\n' +
            'npm\tnpm cache\t0.9 GB\n.cache/go-build\ttoo slow to size\n' +
            'Library/Developer/Xcode/DerivedData\tnot read\n',
        'machine\tThis Mac\nfree\t434.6 GB\n',
    ]);
}

// value: the line of the images, as `storage show` says them.
function shown(more: object): string {
    const usage = { free: 1024, machine: 'This Mac', used: 1024, ...more };
    const lines = said('storage.show', usage).split('\n');
    return lines.find((line) => line.startsWith('images')) ?? '';
}

// invariant: what the images take is told apart from what a free gives back, and one not read is never said 0.
function imagesTaken(): void {
    // Given - image totals with no reclaimable space, some reclaimable space or incomplete readings
    const lines = [
        shown({ fetched: { frees: 0, size: 36_221 }, images: 36_221 }),
        shown({ fetched: { frees: 5120, size: 41_341 }, images: 41_341 }),
        shown({ fetched: { size: 36_221, unsized: 1 }, images: 36_221 }),
        shown({ fetched: { size: 0, unsized: 1 }, images: 0 }),
        shown({}),
    ];

    // Then - the report distinguishes space in use, possible savings, missing sizes and an absent reading
    expect(lines).toStrictEqual([
        'images\t35.4 GB: none to free now, `spwn images list` names those in use',
        'images\t40.4 GB: `spwn storage free --folder images` frees 5 GB of it',
        'images\t35.4 GB, and 1 not sized',
        'images\t1 not sized',
        'images\tnot read',
    ]);
}

// invariant: a validation says one sentence per thing a file refuses, the key, what is wrong and the repair, and a
// file that refuses nothing says so.
function validationRows(): void {
    // Given - a Machinefile with several validation errors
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

    const told = said('machinefile.validate', validation);

    // Then - each refusal stays on its own row with its explanation
    expect(told).toBe(
        'valid\tno\n' +
            'near.yaml\tgreting: nothing owns that key; repair: remove the key\n' +
            'near.yaml\tthe file: the file is no YAML; repair: write it again\n' +
            'good.yaml\tnothing refused\n',
    );
}

// invariant: an empty journal says so, and the memory is the sorted text its call promises.
function journalAndMemory(): void {
    // Given - an empty journal and a memory dump
    const dump = {
        rows: [
            { document: '{"name":"dev"}', key: 'dev', store: 'machine.machines' },
            { document: '{"on":true}', key: 'ports', store: 'machine.extensions' },
        ],
    };

    const told = [said('journal.show', { damaged: [], lines: [] }), said('memory.dump', dump)];

    // Then - the journal announces its empty state and the dump remains readable text
    expect(told).toStrictEqual([
        'the journal holds no line yet\n',
        'machine.machines\tdev\t{"name":"dev"}\nmachine.extensions\tports\t{"on":true}\n',
    ]);
}

describe('said', () => {
    test(
        'a document with no presenter of its own is drawn key by key, never as JSON',
        genericFields,
    );

    test('an empty list is said empty under its key', emptyList);

    test('a Machinefile says the scopes and the protection it gives', givenByAFile);

    test('a plan says each step by what it does, then the line that applies it', planSteps);

    test(
        'a plan on another machine names it, and a plan with no step says nothing is to do',
        emptyPlan,
    );

    test(
        'a mise pin overridden by the owner is explained with and without another step',
        overriddenPin,
    );

    test('a plan marks a step that runs as root and a step that takes back', stepMarks);

    test('a plan of a phase is applied by the line that names its phase', planPhase);

    test('an apply says the last line each manager wrote', appliedSteps);

    test(
        'an update says the last line each manager wrote, and one that moves nothing says so',
        updatedSteps,
    );

    test('what a disk holds and frees is said in gigabytes', diskUnits);

    test('what the images take is said apart from what a free gives back', imagesTaken);

    test('a validation says each refusal as one sentence on its row', validationRows);

    test('an empty journal says so, and the memory is printed as text', journalAndMemory);

    test('a removal without a receipt says what stayed in both terminal answers', () => {
        // Given - an approved plan that can run no package command
        const says = 'left tool, no receipt. To remove it yourself, run `sudo apt-get remove tool`';

        // Then - the owner can read the command without JSON
        expect(
            said('machinefile.apply', {
                ...planned,
                steps: [],
                notices: [{ key: 'plugins', says }],
            }),
        ).toContain(says);
        expect(said('plugins.remove', { machine: 'dev', steps: [], notices: [says] })).toContain(
            says,
        );
    });
});
