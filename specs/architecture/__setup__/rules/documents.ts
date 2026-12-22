import { deepStrictEqual, equal, ok } from 'node:assert/strict';

import { withDocuments } from '../../../../core/extension/filed.ts';
import { given } from '../../../../core/kernel/confirmation/confirmation.ts';
import { background } from '../../../../core/kernel/confirmation/context.ts';
import { checkedRun } from '../../../../core/machine/overview/specs/overview/__setup__/checked.ts';
import { source } from '../../../../core/machine/plugin/internal/application/source.ts';
import { packDocument } from '../../../../core/machine/plugin/internal/domain/pack.ts';
import { resolve, unruled } from '../../../../core/machine/plugin/internal/domain/resolution.ts';
import {
    installing,
    recordOf,
    updating,
} from '../../../../core/machine/plugin/specs/plugin/__setup__/bench.ts';
import { defaultedRun } from '../../../../core/machine/plugin/specs/plugin/__setup__/defaulted.ts';
import { pluginRun } from '../../../../core/machine/plugin/specs/plugin/__setup__/pinned.ts';
import { inWorld } from '../../../../core/machine/plugin/specs/plugin/__setup__/store.ts';
import { run } from '../../../../core/machine/plugin/specs/plugin/files/__setup__/home.ts';
import { document as manifest } from '../../../../core/plugin/manifest.ts';
import {
    run as effectRun,
    reads,
} from '../../../../core/plugin/specs/effecttest/proof/__setup__/effecttest.ts';
import {
    provisioned,
    worker,
} from '../../../../core/plugin/specs/schema/provision/__setup__/batch.ts';
import {
    casesFrom,
    checkDeclared,
    declarations,
    declaredFile,
    judgeCase,
    owedOf,
    pendingLine,
    pendingOf,
} from '../../../../core/plugin/specs/schema/provision/__setup__/cases.ts';
import type {
    Case,
    Described,
    Ledger,
} from '../../../../core/plugin/specs/schema/provision/__setup__/cases.ts';
import {
    files,
    formula,
    name,
    pkg,
} from '../../../../core/plugin/specs/schema/provision/__setup__/machine.ts';
import type {
    Ground,
    Machine,
} from '../../../../core/plugin/specs/schema/provision/__setup__/machine.ts';
import { effects } from '../../../../store/store.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

const ownRun = effectRun(effects);
const provision = 'core/plugin/specs/schema/provision.cases.yaml';

// value: every document a person writes that is described on the schema of the kernel: a plugin, and a plugin pack
// (plan amendment 187); the next one is the Machinefile. A record of the engine's memory is not one: S-13 leaves it to
// the memory's own proofs.
export const documents: readonly Described[] = [
    {
        document: manifest,
        effects: checkedRun(defaultedRun(pluginRun((text) => ownRun(text)?.message ?? ''))),
        folder: 'core/plugin',
        name: 'manifest',
    },
    {
        document: packDocument,
        effects: null,
        folder: 'core/machine/plugin/internal/domain',
        name: 'pack',
    },
];

// value: the folders that describe a document the gate holds.
export const heldFolders: readonly string[] = documents.map((d) => d.folder);

const casesOf = (d: Described): string => `${d.folder}/specs/schema/${d.name}.cases.yaml`;

function casesIn(tree: Tree, d: Described, ledger: Ledger): readonly Case[] {
    const paths = [casesOf(d)];
    if (d.document === manifest) {
        paths.push('core/plugin/specs/schema/contributions.cases.yaml', provision);
    }
    return paths.flatMap((file) => {
        try {
            const cases = casesFrom(file, tree.files.read(file));
            if (tree.effects !== undefined || cases.length === 0) {
                return cases;
            }
            if (file !== provision) {
                return cases.map((one) =>
                    one.proves.includes('settings.values effect') ? { ...one, run: signed } : one,
                );
            }
            const answer = provisioned(cases, import.meta.path);
            return cases.map((one) => ({ ...one, run: (text: string) => answer(one, text) }));
        } catch (error) {
            const said = error instanceof Error ? error.message : String(error);
            ledger.untrue.push(`${file}: ${said.split(/\s+/u).join(' ')}`);
            return [];
        }
    });
}

export function ledgerOf(tree: Tree, d: Described): Ledger {
    const ledger: Ledger = {
        declared: d.document === manifest ? declarations(tree.files.read(declaredFile)) : new Map(),
        owed: owedOf(d),
        pending: [],
        proved: new Map(),
        shrunk: [],
        unowed: [],
        unproved: [],
        untrue: [],
    };
    for (const one of casesIn(tree, d, ledger)) {
        judgeCase(tree.effects === undefined ? d.effects : tree.effects, d, one, ledger);
    }
    const raw = tree.files.read(pendingOf(d)) ?? '';
    for (const line of raw
        .trim()
        .split('\n')
        .filter((each) => each !== '')) {
        pendingLine(d, line, ledger);
    }
    checkDeclared(ledger);
    for (const owed of ledger.owed) {
        if (ledger.declared.has(owed)) {
            continue;
        }
        if (!ledger.proved.has(owed) && !ledger.pending.includes(owed)) {
            ledger.unproved.push(
                `${pendingOf(d)}: \`${d.document.named()} ${owed}\` is owed: no case proves it, and no line says it is pending`,
            );
        }
    }
    return ledger;
}

function accounted(tree: Tree, pick: (ledger: Ledger) => readonly string[]): readonly string[] {
    return documents.flatMap((d) => pick(ledgerOf(tree, d)));
}

// invariant: each obligation has a case, a pending line or a checked declaration without a consumer.
export const supported: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.unproved),
    id: 'S-09',
    name: 'every property of a document is proved, pending or declared without a consumer',
    protects:
        'what is supported is exactly the properties a description lists, and each owes its proofs: each check needs a case, a pending line or a reason why no consumer exists',
};

// invariant: a case and a pending line name a proof the document owes: a key that leaves the schema takes its cases
// and its lines with it.
export const owedAlone: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.unowed),
    id: 'S-10',
    name: 'a proof names what its document owes',
    protects:
        'a key that leaves a description takes its cases and its pending lines with it, in the same change',
};

// invariant: the pending list only shrinks: a line a case already proves is removed, and none is written twice.
export const shrinking: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.shrunk),
    id: 'S-11',
    name: 'the pending list only shrinks',
    protects:
        'a proof that waits is a line someone removes: a line a case already proves, or a line written twice, fails',
};

// invariant: a case is true: its document is read with exactly the refusals it says, and it exercises each proof it
// claims; an effect proof is true when it bites.
export const truthful: Rule = {
    check: (tree) => accounted(tree, (ledger) => ledger.untrue),
    id: 'S-12',
    name: 'a case proves what it claims',
    protects:
        'a case is a small document, the exact refusals it is read with, and the proofs it claims: a sentence that changed, or a claim its document does not exercise, fails; and an `effect` it claims is proved by the one run on fake systems, which bites: red without the property, red again with its word swapped',
};

function signed(text: string): string {
    const failure = ownRun(text);
    if (failure !== undefined) {
        return failure.message;
    }
    const effect = effects.find((one) => one.name === 'git-signing');
    const [parsed] = manifest.parse('clock', text);
    const setting = parsed?.settings?.find((one) => one.name === 'git-signing');
    if (effect === undefined || setting === undefined) {
        return 'no signing effect';
    }
    const trace = (setting.values ?? []).map((value) =>
        Object.entries(reads(effect, value, 'git/included'))
            .map(([system, seen]) => [system, seen.git?.at(-1)])
            .toSorted(([a], [b]) => (a ?? '').localeCompare(b ?? '')),
    );
    const expected = ['true', 'false'].map((value) => [
        ['macos', `commit.gpgsign=${value}`],
        ['ubuntu-24.04', `commit.gpgsign=${value}`],
    ]);
    return Bun.deepEquals(trace, expected) ? '' : `Git read ${JSON.stringify(trace)}`;
}

const context = given(background());

const bytes = (raw: string): Uint8Array => new TextEncoder().encode(raw);

export function origin(text: string, ...contents: readonly string[]): string {
    return source(bytes(text), contents.map(bytes));
}

function prepared(text: string, ground: Ground) {
    const beside = new Map([[name, text]]);
    if (ground.manager === true) {
        beside.set('@case/tool', formula);
    }
    const dev = inWorld(ground.system ?? 'linux', { beside, files, store: false });
    dev.packages.add(pkg);
    for (const item of ground.held ?? []) {
        dev.held.add(item);
    }
    dev.homeFiles.set('.claude.json', '{"theme":"dark","mcpServers":{"mine":{"command":"mine"}}}');
    dev.homeFiles.set('.gitconfig', '[user]\n\tname = Ada\n');
    dev.homeFiles.set('.claude/settings.json', '{"theme":"dark"}\n');
    return dev;
}

function recording(dev: ReturnType<typeof prepared>, ground: Ground): string[][] {
    const asked: string[][] = [];
    const answer = dev.run.bind(dev);
    const execute: typeof dev.run = async (call, ...argv) => {
        asked.push([...argv]);
        if (ground.home !== undefined && argv[2]?.startsWith('act=file-') === true) {
            deepStrictEqual([argv[0], argv[1], argv[3]], ['/bin/sh', '-c', 'sh']);
            const paths = argv.slice(4, 6);
            ok(paths.every((part) => !part.startsWith('/') && !part.split('/').includes('..')));
            return { exit: run(ground.home, argv), output: '' };
        }
        return await answer(call, ...argv);
    };
    Object.defineProperty(dev, 'run', { value: execute });
    return asked;
}

const machine: Machine = (text, ground = {}) => {
    const dev = prepared(text, ground);
    const key = dev.part.keys?.find((one) => one.name === 'plugins');
    const wanted = JSON.stringify([ground.manager === true ? '@case/tool' : name]);
    const filed = withDocuments(context, new Map([['plugins', wanted]]), new Map());
    const asked = recording(dev, ground);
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
            admin.push(step.run());
            return await dev.run(call, ...step.run());
        });
        if (failed !== undefined) {
            throw failed;
        }
        const steps = plan.steps.map((step) => step.run());
        const privileged = plan.steps.filter((step) => step.root()).map((step) => step.run());
        deepStrictEqual(admin, privileged);
        equal(done.length, steps.length);
        const record = await recordOf(dev.shelf, context, name);
        return { admin, ran: asked.slice(before), record, steps };
    };
    const update = async () => {
        const [exit, , error] = await dev.command(...updating(name));
        deepStrictEqual([exit, error], [0, '']);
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
    return { asked, dev, install, prepare, refuse, elsewhere, origin, update };
};

if (import.meta.main) {
    await worker(machine);
}
