import { describe, expect, test } from 'vitest';

import { Json } from '../../../infrastructure/outbound/data/json.ts';
import { person, pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { calls, present, shortened } from '../../../presentation/presenter/presenters.ts';
import type { View } from '../../../presentation/ui/view.ts';
import { Written } from '../__setup__/run.ts';

// value: one document of each presenter, by the call that answers it, as the engine sends it.
const documents: Readonly<Record<string, unknown>> = {
    'devices.key': {
        fingerprint: 'SHA256:2bm3sY5bNj1Xzr8jFv6gNnz3vYhLx0Zc0p6nYq1c0aE',
        key: 'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBA==',
        made: true,
    },
    'engine.notices': {
        body: 'machines.create is done, after 4 min',
        kind: 'act-ended',
        title: 'A long act ended',
    },
    'engine.use': {
        before: 'This Mac',
        machine: 'build',
        since: '2026-11-30T14:02:00Z',
        terminal: 't1',
    },
    'extensions.state': {
        extensions: [
            {
                choices: { default: 'on', switch: 'off' },
                from: 'switch',
                name: 'storage',
                off: ['storage is already off on dev'],
                state: 'off',
            },
            { name: 'ports', says: 'the file is gone', state: 'unread' },
        ],
        file: 'Machinefile',
        machine: 'dev',
        stopped: true,
        unread: ['a line of the file is not read: `telescope`'],
    },
    'journal.show': {
        damaged: ['2026-11-30T09:02:00.000000000Z/000002'],
        lines: [
            {
                at: '2026-11-30T09:00:00Z',
                call: 'plugins.install',
                outcome: 'done',
                output: 'manager stdout and stderr',
            },
            {
                at: '2026-11-30T09:01:00Z',
                call: 'machine.delete',
                failure: 'machine.no-machine',
                outcome: 'refused',
            },
        ],
    },
    'machinefile.apply': {
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', output: 'hello' }],
    },
    'machinefile.covered': {
        absent: ['plugins: install fonts'],
        changes: [
            {
                about: 'kit',
                key: '',
                kind: 'source',
                says: 'the pack kit changed since the preview',
            },
        ],
        covered: false,
        differences: ['the pack kit changed since the preview'],
        machine: 'dev',
        plan: {
            digest: '',
            file: 'Machinefile',
            machine: 'dev',
            steps: [{ does: 'greets', key: 'greeting', run: 'hello' }],
        },
        preview: '5e1f0c3a',
    },
    'machinefile.plan': {
        notices: [
            { key: 'plugins', says: 'the owner pinned node' },
            { key: 'tools', says: 'already supplied' },
        ],
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', run: 'hello' }],
    },
    'machinefile.preview': {
        digest: '5e1f0c3a',
        file: '@spwn/developer',
        plugins: [
            {
                admin: true,
                fetches: ['https://tools.example/setup.tgz'],
                manager: 'apt',
                name: 'git',
                packages: [{ name: 'git', version: 'chosen at install' }],
                requires: ['curl'],
                summary: 'Version control.',
            },
        ],
        sources: [{ digest: 'sha256:2bm3', kind: 'pack', name: 'kit' }],
        steps: [{ does: 'install git', key: 'plugins', root: true, run: 'apt-get install git' }],
        target: { arch: 'arm64', distro: 'ubuntu', release: '24.04', system: 'linux' },
        coverable: true,
        unknown: [{ key: '', kind: 'held', says: 'what the image already holds' }],
        values: [{ from: '@spwn/developer', key: 'image', value: '@spwn/ubuntu-24.04' }],
    },
    'machinefile.validate': {
        files: [
            {
                file: 'Machinefile',
                refused: [
                    { place: 'greting', says: 'nothing owns that key', write: 'remove the key' },
                ],
            },
        ],
        valid: false,
    },
    'machinefile.update': {
        digest: '',
        file: 'Machinefile',
        machine: 'dev',
        steps: [{ does: 'greets', key: 'greeting', output: 'hello' }],
    },
    'machines.create': { name: 'dev', state: 'stopped' },
    'machines.edit': { name: 'dev', state: 'stopped' },
    'machines.list': {
        machines: [
            { name: 'dev', state: 'running' },
            { name: 'lab', state: 'stopped' },
        ],
    },
    'machines.restart': { name: 'dev', state: 'running' },
    'machines.show': { name: 'dev', seen: '5e1f0c3a5e1f0c3a', state: 'running' },
    'machines.start': { name: 'dev', state: 'running' },
    'machines.stop': { name: 'dev', state: 'stopped' },
    'machines.watch': { machines: [{ name: 'dev', state: 'running' }] },
    'memory.dump': {
        rows: [{ document: '{"name":"dev"}', key: 'dev', store: 'machine.machines' }],
    },
    'plugins.import': {
        absent: ['uv'],
        files: ['~/spwn-import/machinefile.yaml', '~/spwn-import/to-sort.yaml'],
        folder: '~/spwn-import',
        machine: 'This Mac',
        managers: ['brew', 'mise'],
        plugins: [
            { brought: false, manager: 'brew', packages: ['gh'], plugin: '@spwn/gh' },
            { brought: true, manager: 'mise', packages: ['node'], plugin: '@spwn/node' },
        ],
        unsorted: [
            { manager: 'brew', package: 'htop' },
            { manager: 'mise', package: 'python', version: '3.13.1' },
        ],
    },
    'rules.list': {
        rules: [
            { id: 'disk', kind: 'blocks', sentence: 'Keep space free.', on: true },
            {
                id: 'images',
                kind: 'acts',
                sentence: 'Remove images.',
                caveat: 'Check the disk.',
                on: false,
            },
        ],
        upkeep: '03:00',
    },
    'storage.free': { free: 445_011, machine: 'dev' },
    'storage.show': {
        free: 444_104,
        images: 2048,
        machine: 'dev',
        rebuilt: [{ goes: 'npm cache', plugin: 'npm', size: 907 }],
        unread: [{ folder: '.cache/go-build', why: 'too-slow' }],
        used: 469_217,
    },
};

// value: a page of blocks, which the generic presenter draws whoever answers it.
const blocks = {
    blocks: [
        {
            facts: [{ label: 'greeting', value: { kind: 'text', quiet: false, text: 'hello' } }],
            kind: 'facts',
            title: '',
        },
    ],
    says: 'ready',
};

// value: a document no presenter of the table draws, which is drawn as it is, key by key.
const drawnAsItIs = {
    findings: [{ check: 'install', repair: 'put the folder on PATH', says: 'no program on PATH' }],
    open: true,
    pid: 40_910,
    since: '2026-12-15T15:38:24Z',
    socket: '/home/ada/.local/state/spwn-next/engine.sock',
};

// value: a person's form with its escapes taken out, to read its words: the escape character, then what it led.
function unescaped(said: string): string {
    return said.replaceAll('\u001B', '').replaceAll(/\[[\d;]*m/gu, '');
}

// value: what a view holds, cell by cell in its order, which the plain form and the human one both carry.
function cells(view: View): readonly string[] {
    return view.blocks.flatMap((block) => {
        switch (block.kind) {
            case 'heading': {
                return [block.text.text];
            }
            case 'fields': {
                return block.fields.flatMap((field) => [field.label, field.value.text]);
            }
            case 'table': {
                return block.rows.flatMap((row) => row.map((one) => one.text));
            }
            case 'lines': {
                return block.lines.map((line) => line.text);
            }
            default: {
                return [block.says, block.repair];
            }
        }
    });
}

// value: every scalar of a document as JSON writes it, but the kind of a block or a cell and a yes or no, which say how
// it is drawn, and the keys its call's text says in short.
function scalars(of: unknown, short: readonly string[] = []): readonly string[] {
    if (Array.isArray(of)) {
        return of.flatMap((one) => scalars(one, short));
    }
    if (typeof of === 'object' && of !== null) {
        return Object.entries(of).flatMap(([key, inner]) =>
            key === 'kind' || short.includes(key) ? [] : scalars(inner, short),
        );
    }
    return typeof of === 'string' || typeof of === 'number' ? [String(of)] : [];
}

// value: the first text of a list the words do not carry in its order, empty when they carry every one.
function missedInOrder(said: string, held: readonly string[]): string {
    let at = 0;
    for (const one of held) {
        const found = said.indexOf(one, at);
        if (found === -1) {
            return one;
        }
        at = found + one.length;
    }
    return '';
}

// value: what one document's three forms leave out: each cell a form misses, each scalar of `--json` it does not say.
function leftOut(call: string, document: unknown): readonly string[] {
    const view = present(call, document);
    if (view === undefined) {
        return [`${call}: no presenter draws it`];
    }
    const out = new Written();
    new Json(out).answer({ call, document, words: '' });
    const envelope: unknown = JSON.parse(out.said);
    const data: unknown =
        typeof envelope === 'object' && envelope !== null
            ? Reflect.get(envelope, 'data')
            : undefined;
    const forms = { human: unescaped(write(person, view)), plain: write(pipe, view) };
    return Object.entries(forms).flatMap(([form, said]) => {
        const missed = missedInOrder(said, cells(view));
        const unsaid = scalars(data, shortened(call)).filter((scalar) => !said.includes(scalar));
        return [
            ...(missed === ''
                ? []
                : [`${call}: the ${form} form does not carry ${missed} in its order`]),
            ...unsaid.map((scalar) => `${call}: the ${form} form does not say ${scalar}`),
        ];
    });
}

function inertJournal(): void {
    const output = 'install\u001B[2J\rover\u009B31m\u0007\t\nmachines.create done';
    const document = {
        lines: [{ at: 'now', call: 'plugins.install', outcome: 'done', output }],
        damaged: [],
    };
    const call = 'journal.show';
    const view = present(call, document);
    if (view === undefined) {
        throw new Error('missing journal');
    }
    const marked = '| install\\u{1b}[2J\\u{d}over\\u{9b}31m\\u{7}\\u{9}\n  | machines.create done';
    const forms = [person, pipe].map((form) => write(form, view));
    expect(
        forms.map((said) => [
            said.includes(marked),
            said.includes('\u001B[2J'),
            said.includes('\r'),
            said.includes('\u009B'),
        ]),
    ).toStrictEqual([
        [true, false, false, false],
        [true, false, false, false],
    ]);
    const out = new Written();
    new Json(out).answer({ call, document, words: '' });
    expect(JSON.parse(out.said)).toMatchObject({ data: document });
}

describe('forms', () => {
    test(
        'manager output cannot repaint the terminal or impersonate an act while JSON keeps its data',
        inertJournal,
    );

    // invariant: one document is said three ways, and they say the same thing: the plain form and the human one, its
    // escapes taken out, carry every cell of the view in its order, and every scalar of the `data` of `--json` is in
    // both. It is proved of every presenter of the table, so a new one has its document here or fails.
    test('testTheThreeFormsOfOneDocumentSayTheSame', () => {
        // Given - the page of blocks, and one document of every presenter of the table
        const unproved = calls().filter((call) => !Object.hasOwn(documents, call));
        const every: (readonly [string, unknown])[] = [
            ['example.read', blocks],
            ['example.status', drawnAsItIs],
            ...calls().map((call) => [call, documents[call]] as const),
        ];

        // Then - every presenter has its document here, and no form leaves out what another says
        expect(unproved).toStrictEqual([]);
        expect(every.flatMap(([call, document]) => leftOut(call, document))).toStrictEqual([]);
    });

    test('a preview that covers no plan ends with a create tied to none', () => {
        // Given - a preview left with a step only the machine can say
        const seen = { coverable: false, digest: '5e1f0c3a', file: '@spwn/developer' };

        // When - it is shown
        const view = present('machinefile.preview', seen);

        // Then - its line creates the machine with no preview
        expect(view === undefined ? '' : cells(view).at(-1)).toBe(
            'create it: `spwn machines create <name> --from @spwn/developer`',
        );
    });

    test('a preview ends with the line that creates its machine, and a plan outside it says each difference first', () => {
        // Given - a preview, and a coverage that holds one difference and one step left out
        const lines = ['machinefile.preview', 'machinefile.covered'].map((call) => {
            const view = present(call, documents[call]);
            return view === undefined ? [] : cells(view);
        });

        // Then - the create names the previewed file and digest, and the coverage says no before its rows
        expect(lines.map((one) => [one.slice(0, 2), one.at(-1)])).toStrictEqual([
            [
                ['file', '@spwn/developer'],
                'create it: `spwn machines create <name> --from @spwn/developer --preview 5e1f0c3a --press <word>`',
            ],
            [['covered', 'no'], expect.any(String)],
        ]);
        expect(lines[1]?.slice(4, 8)).toStrictEqual([
            'differs',
            'the pack kit changed since the preview',
            'left out',
            'plugins: install fonts',
        ]);
    });

    test("this Mac's device key is said alone on the first line, to be copied whole to the other Mac", () => {
        // Given - the answer of devices key
        const document = documents['devices.key'];

        // When - it is said to a pipe and to a person
        const view = present('devices.key', document);
        const said = view === undefined ? [] : [write(pipe, view), unescaped(write(person, view))];

        // Then - each form's first line is the public line, whole, and the fingerprint follows
        expect(said.map((one) => one.split('\n').slice(0, 2))).toStrictEqual([
            [
                'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBA==',
                'SHA256:2bm3sY5bNj1Xzr8jFv6gNnz3vYhLx0Zc0p6nYq1c0aE',
            ],
            [
                'ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBA==',
                'SHA256:2bm3sY5bNj1Xzr8jFv6gNnz3vYhLx0Zc0p6nYq1c0aE',
            ],
        ]);
    });
});
