import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { admitting, presenting } from '../../../engine/device/contract/presented.ts';
import { rooted } from '../../../engine/engine/composition.ts';
import { peered } from '../../../engine/engine/internal/application/peers.ts';
import { calls } from '../../../engine/host/host.ts';
import { filesAt } from '../../../engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { confined, createRoot, escalates, realKernel } from '../../../engine/system/composition.ts';
import type { Kernel } from '../../../engine/system/contract/kernel.ts';
import type { Extension } from '../../../extension/extension.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { given } from '../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { Process } from '../../../kernel/record/process.ts';
import { compose as machinefile } from '../../../machine/machinefile/composition.ts';
import { compose as plugin } from '../../../machine/plugin/composition.ts';
import { compose as setting } from '../../../machine/setting/composition.ts';
import { answered, askedFar, bench, device, scratch } from '../__setup__/bench.ts';

const local = 'link.local';

const encoder = new TextEncoder();

// value: the far calls of the Machinefile and of the settings, each with an input that names no path of the Mac that
// answers.
const far: Readonly<Record<string, unknown>> = {
    'machinefile.apply': { machine: 'dev' },
    'machinefile.diff': { machine: 'dev' },
    'machinefile.list': { machine: 'dev' },
    'machinefile.plan': { machine: 'dev' },
    'machinefile.unfollow': { machine: 'dev' },
    'machinefile.update': { machine: 'dev' },
    'settings.set': { machine: 'dev', name: 'editor', value: 'vim' },
    'settings.show': { machine: 'dev', name: 'editor' },
    'settings.unset': { machine: 'dev', name: 'editor' },
};

// value: the far calls of the Machinefile that read a file, and the files of this Mac a paired Mac may name to them.
const reading = [
    'machinefile.plan',
    'machinefile.apply',
    'machinefile.update',
    'machinefile.diff',
    'machinefile.follow',
];
const paths = ['Machinefile', '../../.ssh/config', 'file:///etc/passwd', ':/etc/passwd'];

// value: the Library of the proofs: one plugin whose install on a Debian runs apt as root.
const library: ReadonlyMap<string, string> = new Map([
    [
        'tool',
        "kind: plugin\nsummary: 'A tool.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [tool]\n",
    ],
]);

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the row of the book a paired Mac of these proofs was admitted for.
const paired = {
    channels: [],
    fingerprint: 'SHA256:parts',
    name: 'mini',
    paired: '1970-01-01T00:00:00Z',
};

// value: the parts of a proof: each call asked at This Mac on the owner's word, or by a paired Mac through the door's
// two refusals, answered by its code or told whole; dev, and every part of the kernel root is made over that was read
// once the parts were composed.
type Parts = {
    readonly ask: (name: string, input: unknown) => Promise<string>;
    readonly dev: Machine;
    readonly far: (name: string, input: unknown) => Promise<string>;
    readonly handlers: readonly Handler[];
    readonly kernel: readonly string[];
    readonly told: (name: string, input: unknown) => Promise<string>;
};

function watched(kernel: Kernel, seen: string[]): Kernel {
    return new Proxy(kernel, {
        get: (target, key, receiver): unknown => {
            seen.push(String(key));
            return Reflect.get(target, key, receiver);
        },
    });
}

// value: a keychain of the proofs that holds nothing and writes down each item the vault opens of it.
function keychainOf(opened: string[]): {
    readonly drop: () => Promise<void>;
    readonly forget: () => Promise<number>;
    readonly keep: () => Promise<void>;
    readonly open: (context: unknown, item: string) => Promise<never>;
} {
    return {
        drop: async () => {
            await Promise.resolve();
        },
        forget: async () => await Promise.resolve(0),
        keep: async () => {
            await Promise.resolve();
        },
        open: async (_context, item) => {
            opened.push(item);
            return await Promise.reject(new Error(`no item ${item}`));
        },
    };
}

function pluginsOver(port: ReturnType<ReturnType<typeof rooted>>): Extension {
    return plugin({
        confine: confined,
        escalates,
        plugin: async (_context, name) => {
            const raw = library.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () => await Promise.resolve([...library.keys()]),
        root: port,
        shelf: new Process(),
    });
}

// value: a call of the parts asked by a paired Mac, told whole: what it answered, or the failure with its chain.
async function toldFar(handler: Handler, input: unknown): Promise<string> {
    const owner = given(background());
    const admitted = admitting(presenting(owner, device), paired);
    const raw = JSON.stringify(input);
    try {
        const said = await peered(handler).invoke(admitted, raw);
        return JSON.stringify(said);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// invariant: the Machinefile, the plugins and the settings are composed as `core/core.ts` composes them: one root made
// over the kernel, the port `rooted` over it handed to the Machinefile and the plugins, the keys of the plugins then of
// the settings handed to the Machinefile, the guard and the confinement of `core/engine/system`; each over a project of
// the proof's own holding `Machinefile`, with dev, a Debian guest Spwn made, whose archive holds `tool`, not installed.
async function parts(file: string): Promise<Parts> {
    const kernel: string[] = [];
    const real = realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    });
    const port = rooted(createRoot(watched(real, kernel)))(async () => await Promise.resolve(true));
    const project = scratch('parts');
    writeFileSync(join(project, 'Machinefile'), file, { mode: 0o644 });
    const files = await filesAt(project);
    const plugins = pluginsOver(port);
    const settings = setting(files, []);
    const part = machinefile(files, [...(plugins.keys ?? []), ...(settings.keys ?? [])], port);
    const dev = newMachine('dev', part)
        .answer('Linux\n', 0, 'uname', '-s')
        .answer(
            'Package: tool\nVersion: 1.0\n',
            0,
            'apt-cache',
            'show',
            '--no-all-versions',
            'tool',
        )
        .answer('', 1, 'dpkg-query', '--show', format, 'tool');
    const open = async (): Promise<Machine> => await Promise.resolve(dev);
    const handlers = [part, settings, plugins].flatMap((one) => calls(one, open, undefined));
    kernel.splice(0);
    const call = (name: string): Handler => {
        const found = handlers.find((one) => one.meta().name === name);
        if (found === undefined) {
            throw new Error(`no call ${name}`);
        }
        return found;
    };
    const owner = given(background());
    return {
        ask: async (name, input) => await answered(call(name).invoke(owner, JSON.stringify(input))),
        dev,
        far: async (name, input) => await askedFar(handlers, given(background()), name, input),
        handlers,
        kernel,
        told: async (name, input) => await toldFar(call(name), input),
    };
}

describe('parts', () => {
    test('every far call of the Machinefile and the settings, asked by a paired Mac, is served, and reaches no root, no hypervisor, no folder and no secret of this Mac', async () => {
        // Given - the composed core over spied grounds and a keychain the vault delivers from
        const opened: string[] = [];
        const on = await bench([], { keychain: keychainOf(opened) });

        // When - each far call is asked by a paired Mac
        const said: Record<string, string> = {};
        for (const [name, input] of Object.entries(far)) {
            said[name] = await on.far(name, input);
        }

        // Then - each served, and no root made over, no hypervisor opened, no folder reached, nothing delivered
        expect(Object.values(said).filter((one) => one === local)).toStrictEqual([]);
        expect([on.spied, opened]).toStrictEqual([{ folders: [], kernel: [], system: [] }, []]);
    });

    test('a far call of the Machinefile that names a file, any file, is link.local before it reads it, on the composed core and on dev', async () => {
        // Given - the composed core, and the parts as it composes them over dev
        const on = await bench();
        const over = await parts('greeting: hello\n');

        // When - each Machinefile call that reads a file is asked by a paired Mac, naming each path
        const said = [];
        for (const name of reading) {
            for (const path of paths) {
                said.push(
                    await on.far(name, { machine: 'dev', machinefile: path }),
                    await over.far(name, { machine: 'dev', machinefile: path }),
                );
            }
        }

        // Then - every one refused at the door, and nothing ran on dev nor reached root
        expect(said).toStrictEqual(said.map(() => local));
        expect([over.dev.ran, over.kernel, on.spied.kernel]).toStrictEqual([[], [], []]);
    });

    test('a far apply of a Machinefile whose plan holds an admin step answers system.root-refused: no root is made over, and no step runs on dev', async () => {
        // Given - dev following a Machinefile that installs `tool`, whose plan holds an admin step, and its plan read far
        const over = await parts('plugins: [tool]\n');
        const followed = await over.ask('machinefile.follow', {
            machine: 'dev',
            machinefile: 'Machinefile',
        });
        const plan = await over.far('machinefile.plan', { machine: 'dev' });
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(plan)?.groups?.digest ?? '';
        over.dev.ran.splice(0);

        // When - a paired Mac applies the plan it read
        const applied = await over.told('machinefile.apply', { machine: 'dev', seen: digest });

        // Then - followed and planned, the apply refused by root's port for a far caller, nothing run, no root made over
        expect([
            followed.startsWith('{'),
            plan.includes('apt-get install -y -qq tool'),
        ]).toStrictEqual([true, true]);
        expect(applied).toContain(
            "system.root-refused: dev: root is asked only on This Mac's own engine, never by a paired device",
        );
        expect([
            over.dev.ran.filter((line) => line.startsWith('apt-get')),
            over.kernel,
        ]).toStrictEqual([[], []]);
    });

    test('the settings asked far on dev are served and reach no root; every call of the plugins is link.local to a paired Mac, before it runs', async () => {
        // Given - the parts as the core composes them over dev
        const over = await parts('greeting: hello\n');

        // When - the settings are asked by a paired Mac, then each call of the plugins
        const settings = [];
        for (const name of ['settings.set', 'settings.show', 'settings.unset']) {
            settings.push(await over.far(name, far[name]));
        }
        const plugins = [];
        for (const handler of over.handlers.filter((one) =>
            one.meta().name.startsWith('plugins.'),
        )) {
            plugins.push(await over.far(handler.meta().name, { machine: 'dev' }));
        }

        // Then - the settings served, the plugins refused at the door, nothing ran on dev, no root made over
        expect(settings.filter((one) => one === local)).toStrictEqual([]);
        expect([plugins.length > 0, plugins.every((one) => one === local)]).toStrictEqual([
            true,
            true,
        ]);
        expect([over.dev.ran.filter((line) => line.startsWith('apt')), over.kernel]).toStrictEqual([
            [],
            [],
        ]);
    });
});
