import { settled } from '@spwn/test/double';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { withDocuments } from '../../../../../extension/filed.ts';
import type { Carried, Prepared } from '../../../../../extension/key.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { source } from '../../../internal/application/source.ts';
import { inWorld, planOf } from '../__setup__/store.ts';
import { rootOf } from '../__setup__/sudo.adapter.ts';
import { bunPlaced } from '../__setup__/world.adapter.ts';

// value: the step of agent-browser a plan names before Bun is on the machine.
const checkedLater =
    'install agent-browser with bun for @spwn/agent-browser, checked once Bun is installed';

// value: the files of an invented fleet that `@fleet/workshop` and `@fleet/foundry` read: the Machinefiles, their packs
// and the plugins of the fleet they name.
const fleet = join(import.meta.dir, '__fixtures__/harbour-fleet');

// value: what the proof reads of a file of the fleet: the packs of a Machinefile, the plugins of a pack, and what a
// plugin requires.
type Read = {
    readonly packs?: readonly string[];
    readonly plugins?: readonly string[];
    readonly requires?: readonly string[];
};

// invariant: a document of keys is read as a file of the fleet, whose keys the proof then holds to what it expects.
function isRead(value: unknown): value is Read {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOf(path: string): Read {
    const parsed: unknown = Bun.YAML.parse(readFileSync(join(fleet, path), 'utf8'));
    if (!isRead(parsed)) {
        throw new Error(`${path} holds no map of keys`);
    }
    return parsed;
}

// value: the file of a plugin or a pack of the fleet, by its Library name, `@fleet/<name>`.
function fileOf(folder: string, name: string): string {
    return `${folder}/${name.slice('@fleet/'.length)}.yaml`;
}

// value: every plugin of the store `@fleet/workshop` installs: those its packs name, and those the fleet's plugins
// of its packs require, through every plugin of the fleet they require in turn.
function storePluginsOf(machinefile: string): readonly string[] {
    const named = (readOf(machinefile).packs ?? []).flatMap(
        (pack) => readOf(fileOf('packs', pack)).plugins ?? [],
    );
    const found = new Set<string>();
    const seen = new Set<string>();
    const walk = (name: string): void => {
        if (seen.has(name)) {
            return;
        }
        seen.add(name);
        if (name.startsWith('@spwn/')) {
            found.add(name);
            return;
        }
        for (const required of readOf(fileOf('plugins', name)).requires ?? []) {
            walk(required);
        }
    };
    for (const name of named) {
        walk(name);
    }
    return [...found].toSorted();
}

// value: every file of a folder of the fleet, by its Library name, `@fleet/<name>`, and its text.
function filesOf(folder: string): ReadonlyMap<string, string> {
    return new Map(
        readdirSync(join(fleet, folder))
            .filter((file) => file.endsWith('.yaml'))
            .map((file) => [
                `@fleet/${file.slice(0, -'.yaml'.length)}`,
                readFileSync(join(fleet, folder, file), 'utf8'),
            ]),
    );
}

function inline(name: string): string {
    const raw = readFileSync(join(fleet, 'plugins', `${name}.yaml`));
    return `run the install script of @fleet/${name}:\ninline command from plugin ${source(raw, [])}:`;
}

// value: the two lines a step of an inline script opens with, before the lines of the script itself.
function headOf(does: string, end = '\n'): string {
    return does.split(end).slice(0, 2).join('\n');
}

// value: the admin steps of a plan, each with its exact command, as the Machinefile asks the rights for them.
function adminOf(prepared: Prepared): readonly Admin[] {
    return prepared.steps
        .filter((step) => step.root())
        .map((step) => {
            const [program = '', ...args] = step.run();
            return { command: { args, program }, does: step.does() };
        });
}

// value: the key `packs` of a Machinefile, prepared for the packs it names on a machine of the world and carried out as
// the Machinefile carries it, the rights for its admin steps asked once: the plan, what ran, and the failure that
// stopped it.
async function applied(
    world: ReturnType<typeof inWorld>,
    packs: readonly string[],
): Promise<readonly [Prepared, readonly Carried[], Error | undefined]> {
    const key = (world.part.keys ?? []).find((one) => one.name === 'packs');
    if (key?.prepare === undefined) {
        throw new Error('the brick gives no key `packs` that carries out its own steps');
    }
    const prepared = await key.prepare(
        withDocuments(background(), new Map(), new Map()),
        world,
        JSON.stringify(packs),
        [],
    );
    const port = await rootOf(background(), world);
    const authorized = await port.authorize(background(), adminOf(prepared));
    const [done, failed] =
        (await prepared.carry?.(given(background()), async (ran, step) => {
            const [program = '', ...args] = step.run();
            const answer = await authorized.run(ran, { args, program });
            return { exit: answer.exit, output: answer.output };
        })) ?? ([[], undefined] as const);
    return [prepared, done, failed];
}

describe('fleet', () => {
    afterEach(settled);

    // invariant: every plugin of the store the fleet's Linux bench names plans on a fresh Ubuntu of the world, alone and
    // all together, so `machinefile plan` of `@fleet/workshop` is refused by no plugin of the store (MF day M1, plan
    // amendment 198).
    test('every plugin of the store @fleet/workshop installs plans on Linux, alone and all together', async () => {
        // Given - the store's plugins the fleet's Linux bench installs, read from its files
        const named = storePluginsOf('machinefiles/workshop.yaml');

        // When - each is planned alone on a fresh Ubuntu of the world, then all of them together
        const alone: (readonly [string, number, string])[] = [];
        for (const name of named) {
            const [exit, , refused] = await planOf(inWorld('linux'), name);
            alone.push([name, exit, refused]);
        }
        const [exit, answered, refused] = await planOf(inWorld('linux'), ...named);

        // Then - the set is the bench's, and every plan answers, each plugin among the steps of the whole
        expect(named).toStrictEqual([
            '@spwn/agent-browser',
            '@spwn/bat',
            '@spwn/build-essential',
            '@spwn/docker',
            '@spwn/eza',
            '@spwn/fd',
            '@spwn/gh',
            '@spwn/git',
            '@spwn/git-identity',
            '@spwn/hyperfine',
            '@spwn/jq',
            '@spwn/mise',
            '@spwn/ripgrep',
            '@spwn/rustup',
            '@spwn/tmux',
            '@spwn/uv',
            '@spwn/zstd',
        ]);
        expect(alone).toStrictEqual(named.map((name) => [name, 0, ''] as const));
        expect([exit, refused]).toStrictEqual([0, '']);
        expect(named.filter((name) => !answered.includes(name))).toStrictEqual([
            '@spwn/git-identity',
        ]);
    });

    // invariant: every plugin of the store the fleet's build Mac installs, its gate toolchain among them, plans on a fresh
    // Mac of the world, alone and all together, so `machinefile plan` of `@fleet/foundry` is refused by no plugin of
    // the store (plan amendment 210).
    test('every plugin of the store @fleet/foundry installs plans on macOS, alone and all together, mise and rustup among them', async () => {
        // Given - the store's plugins the fleet's build Mac installs, read from its files
        const named = storePluginsOf('machinefiles/foundry.yaml');

        // When - each is planned alone on a fresh Mac of the world, then all of them together
        const alone: (readonly [string, number, string])[] = [];
        for (const name of named) {
            const [exit, , refused] = await planOf(inWorld('macos'), name);
            alone.push([name, exit, refused]);
        }
        const [exit, , refused] = await planOf(inWorld('macos'), ...named);

        // Then - the set is the build Mac's, and every plan answers
        expect(named).toStrictEqual([
            '@spwn/agent-browser',
            '@spwn/git',
            '@spwn/git-identity',
            '@spwn/mise',
            '@spwn/rustup',
        ]);
        expect(alone).toStrictEqual(named.map((name) => [name, 0, ''] as const));
        expect([exit, refused]).toStrictEqual([0, '']);
    });

    // invariant: the whole Machinefile of the fleet's Linux bench, its packs and the fleet's plugins they name, plans and
    // applies on a fresh Ubuntu of the world, which holds no Bun until the plan's own step installs it (plan amendment
    // 199, EXACT-LATER): agent-browser's name is asked of Bun once the plan's own step installed it, and installed at
    // the version it answered; the ink press's root part runs through the one port of root, as the admin step the
    // plan authorized, before its user part runs as the user (plan amendment 200).
    test('the whole of @fleet/workshop plans and applies on a fresh Ubuntu with no Bun', async () => {
        // Given - a fresh Ubuntu of the world whose Library holds the store and the fleet's plugins and packs
        const dev = inWorld('linux', { beside: filesOf('plugins'), store: true }, filesOf('packs'));

        // When - the key `packs` of @fleet/workshop is prepared and carried out on it
        const [prepared, done, failed] = await applied(
            dev,
            readOf('machinefiles/workshop.yaml').packs ?? [],
        );

        // Then - all ran in order: ink-press-root as root, then ink-press; agent-browser after Bun, at its answer
        expect(prepared.steps.map((step) => step.does())).toContain(checkedLater);
        const does = done.map((step) => headOf(step.does));
        expect([failed, does.length]).toStrictEqual([undefined, prepared.steps.length]);
        const gate = prepared.steps
            .filter((step) => step.does().includes('ink-press'))
            .map((step) => [headOf(step.does()), step.root()]);
        expect([gate, does.filter((one) => one.includes('ink-press'))]).toStrictEqual([
            [
                [inline('ink-press-root'), true],
                [inline('ink-press'), false],
            ],
            [inline('ink-press-root'), inline('ink-press')],
        ]);
        const shell = prepared.steps
            .filter((step) => step.does().includes('@fleet/guest-shell'))
            .map((step) => [headOf(step.does()), step.root()]);
        expect([
            shell,
            does.indexOf(inline('guest-shell')) >
                does.findIndex((one) => one.includes('for @spwn/docker')),
        ]).toStrictEqual([[[inline('guest-shell'), true]], true]);
        const installer = does.findIndex((one) =>
            one.startsWith('run the install script of @spwn/bun'),
        );
        const browser = does.indexOf(
            'install agent-browser (1.0.0) with bun for @spwn/agent-browser',
        );
        const placed = dev.ran.indexOf(bunPlaced);
        expect([
            installer !== -1,
            browser > installer,
            placed !== -1,
            dev.ran.indexOf('bun pm view agent-browser --json') > placed,
            dev.held.has('bun'),
            dev.held.has('bun:agent-browser@1.0.0'),
        ]).toStrictEqual([true, true, true, true, true, true]);
    });

    // invariant: the fleet's guest-shell adds its user to the group docker, so planned alone it installs Docker first,
    // which makes that group, then runs as root (plan amendment 204 (b)).
    test('the guest shell planned alone installs Docker first, then runs as root', async () => {
        // Given - a fresh Ubuntu of the world whose Library holds the store and the fleet's plugins
        const dev = inWorld('linux', { beside: filesOf('plugins'), store: true });

        // When - the guest shell alone is planned on it
        const [exit, answered, refused] = await planOf(dev, '@fleet/guest-shell');

        // Then - Docker's install comes before the guest shell's script, the last step of the plan
        const does = [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)].map(
            (one) => one.groups?.does ?? '',
        );
        expect([
            exit,
            refused,
            does.some((one) => one.endsWith('for @spwn/docker')),
            headOf(does.at(-1) ?? '', String.raw`\n`),
        ]).toStrictEqual([0, '', true, inline('guest-shell')]);
    });

    // invariant: the ink press's root part reaches root only as the admin step its `sudo: true` makes it; the same
    // script run as the user refuses the whole apply before any step runs, as every step that is no admin step is
    // judged (plan amendment 200).
    test('the ink press root part run as the user refuses the apply of @fleet/workshop before anything runs', async () => {
        // Given - the fleet's plugins, ink-press-root's method without its `sudo: true`
        const plugins = new Map(filesOf('plugins'));
        plugins.set(
            '@fleet/ink-press-root',
            (plugins.get('@fleet/ink-press-root') ?? '').replace('              sudo: true\n', ''),
        );
        const dev = inWorld('linux', { beside: plugins, store: true }, filesOf('packs'));

        // When - the key `packs` of @fleet/workshop is prepared and carried out on it
        const [, done, failed] = await applied(
            dev,
            readOf('machinefiles/workshop.yaml').packs ?? [],
        );

        // Then - the apply is refused by the escalation guard; nothing ran, the machine holds nothing
        expect([failed?.message, done, [...dev.held]]).toStrictEqual([
            'plugins.escalates: @fleet/ink-press-root: run the install script of @fleet/ink-press-root',
            [],
            [],
        ]);
    });
});
