import { defineCall } from '../../extension/bind.ts';
import type { Call } from '../../extension/command.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import { byLeaf, keeps, moving } from '../../extension/filed.ts';
import { defineKey, Key } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { listing, plugIcon } from '../../extension/page.ts';
import { refusal, strict } from '../../extension/strict.ts';
import { foreseeing } from '../../kernel/call/foreseen.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { asksPerson } from '../../kernel/confirmation/known.ts';
import { declare, kept, open } from '../../kernel/record/record.ts';
import type { Carry, Shelf } from '../../kernel/record/record.ts';
import { allow } from './contract/allow.ts';
import { installDocument, listed as wanted } from './contract/documents.ts';
import type { Standing } from './contract/documents.ts';
import { importOf, installOf, list, move, plan, remove, show, update } from './contract/plugins.ts';
import { allowing } from './internal/application/allowing.ts';
import { blank } from './internal/application/blank.ts';
import type { Declared } from './internal/application/followed.ts';
import { plansOf } from './internal/application/foretelling.ts';
import type { Root } from './internal/application/gateway/gateway.ts';
import { importing } from './internal/application/importing.ts';
import { knownFirst } from './internal/application/knownfirst.ts';
import { prepareUpdate } from './internal/application/moving.ts';
import {
    none,
    packsKey,
    pluginsKey,
    preparePacks,
    preparePlugins,
    recordedPlugins,
} from './internal/application/packs.ts';
import {
    entriesOf,
    managersDocument,
    managersKey,
    pluginsDocument,
} from './internal/application/pins.ts';
import { Plugins } from './internal/application/plugins.ts';
import { recordsOf } from './internal/application/reading.ts';
import type { Handed } from './internal/application/reading.ts';
import { commanded } from './internal/application/removing.ts';
import { standings } from './internal/application/standing.ts';
import { needingOf } from './internal/application/undoing.ts';
import { unchosen } from './internal/domain/versioned.ts';
import { drafts } from './internal/infrastructure/drafts/drafts.ts';
import type { Home } from './internal/infrastructure/drafts/drafts.ts';
import { files } from './internal/infrastructure/library/library.ts';
import type { Kept, Names, Read } from './internal/infrastructure/library/library.ts';
import {
    aboutInstall,
    carried as carriedOf,
    installs,
} from './internal/infrastructure/memory/installs.ts';
import type { Born } from './internal/infrastructure/memory/installs.ts';
import { plugins as drawn } from './internal/infrastructure/page/plugins.ts';

export type { Root } from './internal/application/gateway/gateway.ts';

// value: a guest that does not exist yet, and the version its managers answer, which a preview is planned with.
export const blanks = { blank, unchosen } as const;

// value: the store of the install records, which the engine keeps in its memory: only the owner's installs could
// fill it again, so a reset never empties it.
export const store = declare('plugins.installs', kept, installDocument, aboutInstall);

// value: what a machine renamed takes of the install records: each of its own, under its new name.
export const carried: Carry = carriedOf(store.name);

// value: what the brick is handed: a plugin's file of the Library by its name, the names of every plugin, the bytes of
// a file the store keeps for a plugin, a pack's file of the Library by its name, the shelf of the engine's memory, the
// creation of the machine a word names, which every record is kept under, the port of root of each machine,
// the guard of `core/engine/system` that says whether a program reaches root by itself, and its confinement, which a
// script that is no admin step runs under on a Mac; the kernel's wait, which times a probe of a machine's system; and
// what the file a machine follows declares under a key, which a command typed by hand reads the file's policy from; and
// the home of the account the engine runs in with the one door a folder is opened through, which an import writes its
// draft below.
export type Given = {
    readonly home?: Home | undefined;
    readonly born?: Born | undefined;
    readonly plugin?: Read | undefined;
    readonly plugins?: Names | undefined;
    readonly file?: Kept | undefined;
    readonly pack?: Read | undefined;
    readonly shelf: Shelf;
    readonly root?: Root | undefined;
    readonly escalates?: ((program: string) => boolean) | undefined;
    readonly confine?: ((argv: readonly string[]) => readonly string[]) | undefined;
    readonly wait?: ((ms: number, cancelled?: AbortSignal) => Promise<void>) | undefined;
    readonly declared?: Declared | undefined;
};

// value: the page of a machine's plugins, read by their list, offering the acts it draws (QA-REAL part 3, R6).
const page: NonNullable<Extension['pages']>[number] = {
    acts: [installOf.name, update.name, remove.name],
    answers: list.name,
    blocks: drawn,
    icon: plugIcon,
    id: 'plugins',
    order: 3,
    pattern: listing,
    title: 'Plugins',
};

// value: the names of a document of `plugins:`, each entry a name or a pin.
function namesOf(document: readonly unknown[]): readonly string[] {
    return entriesOf(document).map((one) => one.name);
}

// value: a key of the policy over managers, which plans nothing: `plugins` and `packs` read it (`policiesOf`). Its
// leaves are read one by one over the chain (`byLeaf`), as `prefer` and `deny` were two keys before ADR-030: a file
// that writes `managers.prefer` alone keeps the denials its base wrote, and one that writes `managers.deny` alone
// keeps the base's order (ADR-023).
function policyKey(): Key {
    return byLeaf(
        defineKey({
            name: managersKey,
            plan: async () => await Promise.resolve([]),
            wanted: managersDocument,
        }),
    );
}

// value: the keys of a Machinefile the brick gives: `plugins` and `packs`, one union in order, `packs` waiting on
// `plugins`, the record of each keeping its plugins until they are taken back, which `recordedPlugins` reads back
// (`keeps`, a seam of the core off the API); and `managers`, the chain's policy over managers both read (ADR-022, ADR-030). A document of
// `plugins` is accepted only once each entry reads as a name or a pin. `plugins` carries out the update of every
// record of the file's plugins, of both keys (`moving`, the same seam), as `machinefile update` and the night ask it.
function keysOf(handed: Handed): readonly Key[] {
    const plugins = defineKey({
        name: pluginsKey,
        wanted: pluginsDocument,
        prepare: async (context, machine, document, gone) =>
            await preparePlugins(context, handed, machine, {
                gone,
                wanted: document === undefined ? undefined : namesOf(document),
            }),
        items: namesOf,
    });
    return [
        moving(
            keeps(
                new Key(plugins, {
                    accepts: (raw) =>
                        plugins.accepts?.(raw) ??
                        refusal(() =>
                            raw === '' || raw === 'null'
                                ? []
                                : namesOf(strict(raw, pluginsDocument)),
                        ),
                }),
                recordedPlugins,
            ),
            async (context, machine) => await prepareUpdate(context, handed, machine),
        ),
        policyKey(),
        keeps(
            defineKey({
                name: packsKey,
                after: [pluginsKey],
                wanted,
                prepare: async (context, machine, document, gone) =>
                    await preparePacks(context, handed, machine, { gone, wanted: document }),
                items: none,
            }),
            recordedPlugins,
        ),
    ];
}

function handedOf(given: Given): Handed {
    return {
        confine: given.confine,
        escalates: given.escalates,
        library: files(given.plugin, given.plugins, given.file, given.pack),
        records: installs(open(store, installDocument, given.shelf), given.born),
        root: given.root,
        wait: given.wait,
        declared: given.declared,
    };
}

// value: what is known of the apps of a machine, read through the handle of whoever asks and never changed: what the
// overview judges into the rows of a machine.
export type Standings = (context: Context, machine: Machine) => Promise<readonly Standing[]>;

// value: a plugin of a machine with each plugin recorded there that needs it, which a repair that takes it back names.
export type Needing = (
    context: Context,
    machine: Machine,
    name: string,
) => Promise<readonly string[]>;

// value: the calls that change the plugins of a machine, each bound with the plan it then runs.
function changing(plugins: Plugins, handed: Handed): readonly Call[] {
    const plans = plansOf((machine) => plugins.foreseeing(machine));
    return [
        knownFirst(
            defineCall({
                declaration: installOf,
                plan: plans.install,
                sees: foreseeing(plans.install),
                run: async (context, machine, input) =>
                    await plugins.install(context, machine, input),
            }),
            plugins,
        ),
        defineCall({
            declaration: update,
            plan: plans.update,
            sees: foreseeing(plans.update),
            run: async (context, machine, input) => await plugins.update(context, machine, input),
        }),
        defineCall({
            declaration: remove,
            plan: plans.remove,
            sees: async (context, machine, input) =>
                asksPerson(context)
                    ? await foreseeing(plans.remove)(context, machine, input)
                    : await commanded(context, { handed, machine }, input),
            run: async (context, machine, input) => await plugins.remove(context, machine, input),
        }),
        defineCall({
            declaration: move,
            plan: plans.move,
            run: async (context, machine, input) => await plugins.move(context, machine, input),
        }),
    ];
}

// invariant: the brick gives its calls through the same API an extension does, and reaches for nothing it is not
// handed; with no port of root, a plan with an admin step is refused before anything runs, and with no guard, so is a
// plan with any other step; with no confinement, so is a plan with a script on a Mac; with no reader of the store's
// files, so is a plugin that takes one; with no home or no door, so is an import, before it reads anything.
export function composed(given: Given): {
    readonly needing: Needing;
    readonly part: Extension;
    readonly standing: Standings;
} {
    const handed = handedOf(given);
    const plugins = new Plugins(handed);
    const drafted = { drafts: drafts(given.home), handed };
    const part: Extension = {
        name: 'plugins',
        summary:
            'What a plugin brings to a machine: installed in order, each app by its method, and taken back only as far as it added.',
        grants: [runOnMachine],
        calls: [
            defineCall({
                declaration: list,
                run: async (context, machine, input) => await plugins.list(context, machine, input),
            }),
            defineCall({
                declaration: show,
                run: async (context, machine, input) => await plugins.show(context, machine, input),
            }),
            defineCall({
                declaration: plan,
                run: async (context, machine, input) => await plugins.plan(context, machine, input),
            }),
            ...changing(plugins, handed),
            defineCall({
                declaration: importOf,
                run: async (context, machine, input) =>
                    await importing(context, drafted, machine, input),
            }),
            defineCall({
                declaration: allow,
                run: async (context, machine, input) =>
                    await allowing(context, handed, machine, input),
            }),
        ],
        pages: [page],
        keys: keysOf(handed),
    };
    return {
        needing: async (context, machine, name) =>
            await needingOf(
                context,
                handed.library,
                await recordsOf(context, handed, machine),
                name,
            ),
        part,
        standing: async (context, machine) => await standings(context, handed, machine),
    };
}

// value: the brick alone, as an extension.
export function compose(given: Given): Extension {
    return composed(given).part;
}
