import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { homed, unmade } from '../__setup__/homes.ts';
import { cloned, dataOf, doesOf, openedOver, said, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

// value: a fleet of the proof whose Machinefiles say the policy over managers (ADR-022, under `managers:` by ADR-030):
// `base` prefers a cask, then Bun; `heir` extends it and wants the tool; `child` extends it, denies casks under
// `managers.deny` alone and pins the kit to Bun; `versioned` pins the kit to Bun at a version; `own` extends it and
// writes its own `managers.prefer`, which no manager of the tool is in; `wary` extends the child and writes its own
// `managers.prefer` alone, a cask first, under the child's denial.
const written: Readonly<Record<'machinefiles' | 'plugins', Readonly<Record<string, string>>>> = {
    plugins: {
        kit: `kind: plugin
summary: 'A kit apt, a formula of Homebrew and Bun can each install, pinned by the file that wants it.'
app:
    install:
        apt: [kit]
        brew: kit
        bun: kit
`,
        tool: `kind: plugin
summary: 'A tool apt, Bun, and a formula or a cask of Homebrew can each install.'
app:
    install:
        apt: tool
        brew: tool
        cask: tool
        bun: tool
`,
    },
    machinefiles: {
        base: `kind: machinefile
summary: 'The order of the managers every machine is given.'
managers:
    prefer: [cask, bun]
`,
        child: `kind: machinefile
summary: 'A machine that extends the base, denies a manager and pins one plugin to a manager.'
extends: '@fleet/base'
managers:
    deny: [cask]
plugins:
    - '@fleet/tool'
    - { name: '@fleet/kit', via: bun }
`,
        heir: `kind: machinefile
summary: 'A machine that extends the base and wants the tool.'
extends: '@fleet/base'
plugins:
    - '@fleet/tool'
`,
        own: `kind: machinefile
summary: 'A machine that extends the base and writes its own order.'
extends: '@fleet/base'
managers:
    prefer: [uv]
plugins:
    - '@fleet/tool'
`,
        wary: `kind: machinefile
summary: 'A machine that extends the child and writes its own order, a cask first.'
extends: '@fleet/child'
managers:
    prefer: [cask, apt]
`,
        listed: `kind: machinefile
summary: 'A machine written before ADR-030, its order under the old key.'
prefer: [uv]
plugins:
    - '@fleet/tool'
`,
        mapped: `kind: machinefile
summary: 'A machine written before ADR-030, its denials under the old key, as a map.'
deny: {}
plugins:
    - '@fleet/tool'
`,
        versioned: `kind: machinefile
summary: 'A machine that extends the base and pins one plugin to a manager and a version.'
extends: '@fleet/base'
plugins:
    - { name: '@fleet/kit', via: bun, version: '1.0.0' }
`,
    },
};

const files = ['heir', 'child', 'versioned', 'own', 'wary'] as const;

// value: the fleet of the policy written in a folder of its own, to be cloned as the owner's.
function policyFleet(): string {
    const folder = join(homed(), 'policy');
    for (const [kind, named] of Object.entries(written)) {
        mkdirSync(join(folder, kind), { recursive: true });
        for (const [name, text] of Object.entries(named)) {
            writeFileSync(join(folder, kind, `${name}.yaml`), text);
        }
    }
    return folder;
}

// value: the steps of Bun the inherited order and the pin plan on either system.
const bunTool = 'install tool (1.0.0) with bun for @fleet/tool';
const bunKit = 'install kit (1.0.0) with bun for @fleet/kit';

// value: what one Machinefile of the fleet came to on the machine: whether `machinefile validate` read it whole, and
// the steps its plan said, or the cause its plan was refused with.
type Judged = { readonly valid: boolean; readonly plan: readonly string[] | string };

function causeOf(stdout: string): string {
    const read: unknown = JSON.parse(stdout);
    const error: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'error') : undefined;
    return typeof error === 'object' && error !== null ? String(Reflect.get(error, 'cause')) : '';
}

// invariant: each file is read as the owner reads it: a clone of his fleet added as a source, each file validated,
// followed, planned, then left; the guest holds Bun besides the system's own managers, so every manager of the tool
// but apt on a Mac, and Homebrew on Linux, is there.
async function judged(system: 'linux' | 'macos'): Promise<Readonly<Record<string, Judged>>> {
    const { engine, place, state } = await openedOver(system);
    writeFileSync(state, JSON.stringify({ held: ['bun'], ran: [], refused: [], system }));
    await started(place);
    said(place, ['sources', 'add', 'fleet', '--clone', cloned(homed(), policyFleet())]);
    const seen: Record<string, Judged> = {};
    for (const name of files) {
        const validated = said(place, ['machinefile', 'validate', `@fleet/${name}`, '--on', 'dev']);
        said(place, ['machinefile', 'follow', `@fleet/${name}`, '--on', 'dev']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        seen[name] = {
            plan: planned.exit === 0 ? doesOf(planned.stdout) : causeOf(planned.stdout),
            valid: validated.exit === 0 && dataOf(validated.stdout, 'valid') === true,
        };
        said(place, ['machinefile', 'unfollow', '--on', 'dev', '--yes']);
    }
    await engine.stdin.end();
    return seen;
}

// value: the sentence a key ADR-030 moved under `managers` is refused with, by its name.
function retired(name: string): string {
    return `\`${name}\` is no key of a Machinefile now: the policy over managers is written under \`managers:\`, \`managers: { ${name}: [...] }\` (ADR-030)`;
}

// value: what one file written before ADR-030 came to on every path: what `machinefile validate` refused, the causes
// of its plan and its update, and the refusal of a plugin installed by hand while the machine follows it.
type Retired = {
    readonly validate: unknown;
    readonly plan: string;
    readonly update: string;
    readonly install: string;
};

// value: what every path answers a file written before ADR-030, by the file and the old key it writes.
function refusedFor(file: string, name: string): Retired {
    return {
        install: `plugins.retired-key: ${retired(name)}`,
        plan: `machinefile.key-refused: ${retired(name)}`,
        update: `machinefile.key-refused: ${retired(name)}`,
        validate: [
            {
                file: `@fleet/${file}`,
                refused: [
                    {
                        place: name,
                        says: retired(name),
                        write: 'write under the key the document its owner reads',
                    },
                ],
            },
        ],
    };
}

// value: the refusal a command answered, by its code and its cause; all it answered when it was no refusal.
function refusalOf(stdout: string): string {
    const read: unknown = JSON.parse(stdout);
    const error: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'error') : undefined;
    return typeof error === 'object' && error !== null
        ? `${String(Reflect.get(error, 'code'))}: ${String(Reflect.get(error, 'cause'))}`
        : stdout;
}

async function retiredOn(system: 'linux' | 'macos'): Promise<Readonly<Record<string, Retired>>> {
    const { engine, place, state } = await openedOver(system);
    writeFileSync(state, JSON.stringify({ held: ['bun'], ran: [], refused: [], system }));
    await started(place);
    said(place, ['sources', 'add', 'fleet', '--clone', cloned(homed(), policyFleet())]);
    const seen: Record<string, Retired> = {};
    for (const name of ['listed', 'mapped']) {
        const validated = said(place, [
            'machinefile',
            'validate',
            `@fleet/${name}`,
            '--on',
            'dev',
            '--json',
        ]);
        said(place, ['machinefile', 'follow', `@fleet/${name}`, '--on', 'dev']);
        const planned = said(place, ['machinefile', 'plan', '--on', 'dev', '--json']);
        const updated = said(place, ['machinefile', 'update', '--on', 'dev', '--yes', '--json']);
        const installed = said(place, [
            'plugins',
            'install',
            '@fleet/tool',
            '--on',
            'dev',
            '--confirm',
            '@fleet/tool',
            '--json',
        ]);
        seen[name] = {
            install: refusalOf(installed.stdout),
            plan: refusalOf(planned.stdout),
            update: refusalOf(updated.stdout),
            validate: dataOf(validated.stdout, 'files'),
        };
        said(place, ['machinefile', 'unfollow', '--on', 'dev', '--yes']);
    }
    await engine.stdin.end();
    return seen;
}

describe('policy', () => {
    // invariant: a file that still writes `prefer` or `deny`, whatever under them, a list or a map, is refused by the
    // words of `managers` on every path: its validation, its plan, its update, and a plugin installed by hand while a
    // machine follows it; nothing of it is read, so nothing is installed.
    test('testAFileWrittenBeforeADR030IsRefusedOnEveryPath: prefer as a list, deny as a map, each refused naming managers', async () => {
        // Given - a fresh Ubuntu holding apt and Bun, and the fleet of the policy added as a source
        const system = 'linux';

        // When - each old file is validated, followed, planned, updated, and the tool installed by hand under it
        const seen = await retiredOn(system);

        // Then - every path refuses it with the key to write
        expect(seen).toStrictEqual({
            listed: refusedFor('listed', 'prefer'),
            mapped: refusedFor('mapped', 'deny'),
        });
    }, 300_000);

    // invariant: `managers` and an entry `{ name, via, version }` are keys a Machinefile writes, read through the chain
    // of its `extends`, each leaf of `managers` on its own (ADR-023): an inherited `managers.prefer` orders the managers
    // present, a `managers.deny` drops one whatever the order, `via` holds one plugin to a manager, a version is one no
    // manager of today installs, a file that writes its own `managers.prefer` replaces the base's order whole, and one
    // that writes one leaf keeps the other its chain gave (ADR-022, ADR-030).
    test('testThePolicyOfAChainOrdersDeniesAndPinsOnUbuntu: prefer from the base, deny and via from the child, own prefer replaces, the deny of the child kept under the prefer of its heir', async () => {
        // Given - a fresh Ubuntu holding apt and Bun, and the fleet of the policy added as a source
        const system = 'linux';

        // When - each file is validated, followed and planned
        const seen = await judged(system);

        // Then - read whole; inherited order Bun, the kit held to Bun, the version refused, own order apt, wary apt
        expect(seen).toStrictEqual({
            child: { plan: [bunTool, bunKit], valid: true },
            heir: { plan: [bunTool], valid: true },
            own: {
                plan: [
                    "refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest",
                    'install tool (1.0) with apt for @fleet/tool',
                ],
                valid: true,
            },
            versioned: {
                plan: 'plugins.no-manager: @fleet/kit on linux: apt: the file pins bun; bun: it cannot install version 1.0.0',
                valid: true,
            },
            wary: {
                plan: [
                    "refresh the lists of apt: each version shown below was read from apt's archive when the plan was read, and one that moved since refuses the rest",
                    'install tool (1.0) with apt for @fleet/tool',
                    bunKit,
                ],
                valid: true,
            },
        });
    }, 300_000);

    test('testThePolicyOfAChainOrdersDeniesAndPinsOnMacOS: the inherited cask, denied by the child, never acts, nor under the prefer of its heir', async () => {
        // Given - a fresh Mac holding Homebrew and Bun, and the fleet of the policy added as a source
        const system = 'macos';

        // When - each file is validated, followed and planned
        const seen = await judged(system);

        // Then - read whole; inherited cask, denied by the child for Bun, own order the formula, wary its cask denied
        expect(seen).toStrictEqual({
            child: { plan: [bunTool, bunKit], valid: true },
            heir: { plan: ['install the cask tool (2.0) for @fleet/tool'], valid: true },
            own: { plan: ['install the formula tool (1.0) for @fleet/tool'], valid: true },
            versioned: {
                plan: 'plugins.no-manager: @fleet/kit on macos: brew: the file pins bun; bun: it cannot install version 1.0.0',
                valid: true,
            },
            wary: {
                plan: ['install the formula tool (1.0) for @fleet/tool', bunKit],
                valid: true,
            },
        });
    }, 300_000);
});
