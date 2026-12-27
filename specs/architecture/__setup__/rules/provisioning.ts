import { deepStrictEqual, equal, ok } from 'node:assert/strict';
import { tmpdir } from 'node:os';

import { filesAt } from '../../../../packages/core/engine/specs/extensiontest/__setup__/home.ts';
import { newMachine } from '../../../../packages/core/engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { writtenDown } from '../../../../packages/core/engine/specs/extensiontest/__setup__/spoken.ts';
import { withDocuments } from '../../../../packages/core/extension/filed.ts';
import { given } from '../../../../packages/core/kernel/confirmation/confirmation.ts';
import { background } from '../../../../packages/core/kernel/confirmation/context.ts';
import { writes } from '../../../../packages/core/kernel/step/step.ts';
import type { Step } from '../../../../packages/core/kernel/step/step.ts';
import {
    judgedBy,
    onlyOf,
} from '../../../../packages/core/machine/overview/specs/overview/__setup__/checked.ts';
import {
    runs,
    source,
} from '../../../../packages/core/machine/plugin/internal/application/source.ts';
import {
    resolve,
    unruled,
} from '../../../../packages/core/machine/plugin/internal/domain/resolution.ts';
import { probesIn } from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/batch.adapter.ts';
import {
    installing,
    recordOf,
    removal,
    updating,
} from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/bench.ts';
import { inWorld } from '../../../../packages/core/machine/plugin/specs/plugin/__setup__/store.ts';
import { run } from '../../../../packages/core/machine/plugin/specs/plugin/files/__setup__/home.ts';
import {
    fakeMac,
    held,
    mac as macHome,
} from '../../../../packages/core/machine/plugin/specs/plugin/files/__setup__/macos.ts';
import { compose as settings } from '../../../../packages/core/machine/setting/composition.ts';
import { folder } from '../../../../packages/core/machine/setting/specs/setting/__setup__/proofs.ts';
import { document as manifest } from '../../../../packages/core/plugin/manifest.ts';
import { worker } from '../../../../packages/core/plugin/specs/schema/provision/__setup__/batch.ts';
import {
    name as cased,
    files,
    formula,
    pkg,
    shippedName,
} from '../../../../packages/core/plugin/specs/schema/provision/__setup__/machine.ts';
import type {
    Ground,
    Machine,
    Setting,
} from '../../../../packages/core/plugin/specs/schema/provision/__setup__/machine.ts';
import { opened, removed } from '../../../../packages/test/run/folder.ts';

// value: the file the ledger runs its provisioning cases by, in a process of its own.
export const machineFile: string = import.meta.path;

const context = given(background());

const bytes = (raw: string): Uint8Array => new TextEncoder().encode(raw);

export function origin(text: string, ...contents: readonly string[]): string {
    return source(bytes(text), contents.map(bytes));
}

// value: the sum of what a plugin does, which its items are marked with.
function marked(text: string, ...contents: readonly string[]): string {
    const [, root] = manifest.parse('clock', text);
    ok(root);
    return runs(root, contents.map(bytes));
}

// value: the name of the plugin of a case: one of a shared source, unless the case is about what only the shipped store may do.
const nameOf = (ground: Ground) => (ground.shipped === true ? shippedName : cased);

function prepared(text: string, ground: Ground) {
    const beside = new Map([[nameOf(ground), text]]);
    if (ground.manager === true) {
        beside.set('@case/tool', formula);
    }
    const dev = inWorld(ground.system ?? 'linux', { beside, files, store: false });
    dev.packages.add(pkg);
    for (const item of ground.held ?? []) {
        dev.held.add(item);
    }
    if (ground.arch !== undefined) {
        const facts = { ...dev.facts(), arch: ground.arch };
        Object.defineProperty(dev, 'facts', { value: () => facts });
    }
    dev.homeFiles.set('.claude.json', '{"theme":"dark","mcpServers":{"mine":{"command":"mine"}}}');
    dev.homeFiles.set('.gitconfig', '[user]\n\tname = Ada\n');
    dev.homeFiles.set('.claude/settings.json', '{"theme":"dark"}\n');
    return dev;
}

// invariant: the defaults of a plugin run in a home of the proofs, by the `defaults` of the fake Mac. The restart that
// follows them is recorded and never run, so no process of this computer ends.
function preferred(argv: readonly string[]): boolean {
    const line = argv[2] ?? '';
    return line.startsWith('act=default-') || line.includes('==spwn-default==');
}

// value: a step as the machine of the proofs writes it down: its words, then its input.
function written(step: Step): string[] {
    return [...writtenDown(step.run(), step.input())];
}

function recording(
    dev: ReturnType<typeof prepared>,
    ground: Ground,
    mac: string | undefined,
): string[][] {
    const asked: string[][] = [];
    const answer = dev.run.bind(dev);
    const execute: typeof dev.run = async (call, ...argv) => {
        // invariant: a sign asked among others in one run is recorded in the words it is asked alone.
        asked.push(...(probesIn(argv) ?? [argv]).map((one) => [...one]));
        if (mac !== undefined && preferred(argv)) {
            return await fakeMac(mac).run(call, ...argv);
        }
        if (mac !== undefined && argv[2]?.startsWith('/usr/bin/killall ') === true) {
            return { exit: 0, output: '' };
        }
        return await answer(call, ...argv);
    };
    const handed = dev.runGiven.bind(dev);
    const fed: typeof dev.runGiven = async (call, input, ...argv) => {
        if (ground.home === undefined || argv[2]?.startsWith('act=file-') !== true) {
            return await handed(call, input, ...argv);
        }
        asked.push([...writtenDown(argv, input)]);
        deepStrictEqual([argv[0], argv[1], argv[3]], ['/bin/sh', '-c', 'sh']);
        const paths = argv.slice(4, 6);
        ok(paths.every((part) => !part.startsWith('/') && !part.split('/').includes('..')));
        return { exit: run(ground.home, writes('place a file', argv).given(input)), output: '' };
    };
    Object.defineProperty(dev, 'run', { value: execute });
    Object.defineProperty(dev, 'runGiven', { value: fed });
    return asked;
}

// value: the settings of the plugin, set on dev as a person sets one and planned as a Machinefile does, over the
// Library the engine reads and values kept in a folder of the proofs.
async function setting(text: string): Promise<Setting> {
    const part = settings(await filesAt(folder()), [], onlyOf(cased, text));
    const dev = newMachine('dev', part);
    const filing = part.keys?.find((one) => one.name === 'settings');
    return {
        command: async (...words) => await dev.command('settings', ...words),
        file: async (values) => {
            ok(filing?.prepare);
            const plan = await filing.prepare(context, dev, JSON.stringify(values), []);
            ok(plan.carry);
            const [, failed] = await plan.carry(context, async () => {
                throw await Promise.resolve(new Error('no setting of the case runs as root'));
            });
            if (failed !== undefined) {
                throw failed;
            }
            return plan.steps.map((step) => step.does());
        },
    };
}

// value: an update of what is behind its manager, whose version now is newer than the one recorded.
async function updated(dev: ReturnType<typeof prepared>, words: readonly string[]): Promise<void> {
    await dev.shelf.aged(context);
    const line = words.length === 0 ? updating(cased) : [...updating(), ...words];
    const [exit, , error] = await dev.command(...line);
    deepStrictEqual([exit, error], [0, '']);
}

// value: what a removal by name asked the machine.
async function takenBack(
    dev: ReturnType<typeof prepared>,
    name: string,
    asked: readonly string[][],
): Promise<string[][]> {
    const before = asked.length;
    const [exit, , error] = await dev.command(...removal(name));
    deepStrictEqual([exit, error], [0, '']);
    return asked.slice(before);
}

const machine: Machine = (text, ground = {}) => {
    const dev = prepared(text, ground);
    const name = nameOf(ground);
    const key = dev.part.keys?.find((one) => one.name === 'plugins');
    const wanted = JSON.stringify([ground.manager === true ? '@case/tool' : name]);
    const filed = withDocuments(context, new Map([['plugins', wanted]]), new Map());
    const mac = ground.mac === true ? macHome() : undefined;
    const asked = recording(dev, ground, mac);
    const prepare = async () => {
        ok(key?.prepare);
        return await key.prepare(filed, dev, wanted, []);
    };
    const install = async () => {
        const plan = await prepare();
        const admin: string[][] = [];
        const before = asked.length;
        ok(plan.carry);
        const [done, failed] = await plan.carry(context, async (call, step) => {
            admin.push(written(step));
            return await dev.run(call, ...written(step));
        });
        if (failed !== undefined) {
            throw failed;
        }
        const steps = plan.steps.map(written);
        const privileged = plan.steps.filter((step) => step.root()).map(written);
        deepStrictEqual(admin, privileged);
        equal(done.length, steps.length);
        const record = await recordOf(dev.shelf, context, name);
        return { admin, notices: plan.notices ?? [], ran: asked.slice(before), record, steps };
    };
    const refuse = async () => {
        const told = await dev.command(...installing(name));
        deepStrictEqual([...(await dev.shelf.rows(context))], []);
        return told;
    };
    const elsewhere = () => {
        const [parsed] = manifest.parse('clock', text);
        ok(parsed?.app);
        const system = { families: ['linux'], os: 'linux', ways: [] };
        resolve(name, parsed.app, { named: [], system }, unruled);
    };
    return {
        asked,
        dev,
        install,
        prepare,
        refuse,
        remove: async () => await takenBack(dev, name, asked),
        elsewhere,
        marked,
        origin,
        update: async (...words) => {
            await updated(dev, words);
        },
        held: (...at) => held(mac ?? '', ...at),
        judged: async (...asking) => await judgedBy(text, ...asking),
        setting: async () => await setting(text),
    };
};

// invariant: this process is started with the environment its parent began with, so it never stands in the folder of
// its parent's run: it opens one of its own, and removes it with all the cases made there.
if (import.meta.main) {
    const own = opened(tmpdir());
    process.env.TMPDIR = own;
    try {
        await worker(machine);
    } finally {
        removed(own);
    }
}
