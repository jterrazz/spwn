import type { Files as Door } from '../../engine/system/contract/files.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Call } from '../../extension/command.ts';
import type { History } from '../../extension/concepts.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import type { Key } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { checklistIcon, object } from '../../extension/page.ts';
import { bindPlan } from '../../kernel/call/call.ts';
import { withheld } from '../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { applies, follows, nights, shares } from './contract/documents.ts';
import {
    apply,
    diffOf,
    explain,
    follow,
    list,
    planOf,
    unfollow,
    update,
    validate,
} from './contract/machinefile.ts';
import { followsNone } from './contract/modes.ts';
import { followable } from './internal/application/followable.ts';
import type { Journal } from './internal/application/gateway/journal.ts';
import type { Judges } from './internal/application/gateway/judges.ts';
import type { Root } from './internal/application/gateway/root.ts';
import { unfollowed } from './internal/application/history.ts';
import { Machinefiles } from './internal/application/machinefile.ts';
import { ownersOf } from './internal/application/planning.ts';
import { needed, telling } from './internal/application/reasons.ts';
import { rowed } from './internal/application/rowed.ts';
import { imaging, projectOf, recipeFile, sourced } from './internal/infrastructure/files/files.ts';
import type { Library } from './internal/infrastructure/files/files.ts';
import { plan } from './internal/infrastructure/page/plan.ts';

export { placed } from './internal/infrastructure/files/files.ts';
export type { Library } from './internal/infrastructure/files/files.ts';
export type { Root } from './internal/application/gateway/root.ts';
export type { Judges } from './internal/application/gateway/judges.ts';

// value: the machine of a name, through the handle of this brick there.
type Open = (context: Context, machine: string) => Promise<Machine>;

// value: the longest a night may run, in seconds: it acts on its machine (an archive read, an update, an apply), each
// step as long as it takes, and is cut only past three hours.
const nightBound = 3 * 60 * 60;

const histories: readonly History[] = [
    {
        name: follows,
        description:
            'The Machinefile a machine follows, by its path, the last one it was made to follow.',
        keeps: 1,
    },
    {
        name: applies,
        description:
            'What an apply of a Machinefile last brought under each key, the bound of a removal.',
        keeps: 1,
    },
    {
        name: shares,
        description:
            'The shared sources a machine was allowed to apply at night, by the file it was made to follow.',
        keeps: 1,
    },
    {
        name: nights,
        description:
            'The last night the nightly update of a followed Machinefile took, and the hour it was set to then.',
        keeps: 1,
    },
];

function callsOf(machinefiles: Machinefiles, judges: Judges | undefined): readonly Call[] {
    return [
        defineCall({
            declaration: planOf,
            run: async (context, machine, input) =>
                await machinefiles.plan(context, machine, input),
        }),
        defineCall({
            declaration: apply,
            run: async (context, machine, input) =>
                await machinefiles.apply(context, machine, input),
        }),
        defineCall({
            declaration: update,
            run: async (context, machine, input) =>
                await machinefiles.update(context, machine, input),
        }),
        defineCall({
            declaration: diffOf,
            run: async (context, machine, input) =>
                await machinefiles.diff(context, machine, input),
        }),
        (machine) =>
            bindPlan(
                follow,
                async (context, input) => await machinefiles.follow(context, machine, input),
                async (context, input) => await machinefiles.preview(context, machine, input),
            ),
        defineCall({
            declaration: unfollow,
            run: async (context, machine) => await unfollowed(context, machine),
        }),
        defineCall({
            declaration: validate,
            run: async (context, machine, input) =>
                await machinefiles.validate(context, machine, input),
        }),
        defineCall({
            declaration: explain,
            run: async (context, machine, input) =>
                await machinefiles.explain(context, machine, input),
        }),
        defineCall({
            declaration: list,
            run: async (context, machine) =>
                await rowed(judges, context, machine, await machinefiles.listed(context, machine)),
        }),
    ];
}

// value: what the brick is composed with: the files of the project, through the door below its folder, every key
// the program was given, the port of root of each machine, the Library's read of a Machinefile, and the read of a
// machine's rows, the overview's, and the journal a night writes its line in.
export type Composed = {
    readonly journal?: Journal | undefined;
    readonly project: Door;
    readonly keys: readonly Key[];
    readonly root: Root | undefined;
    readonly library?: Library | undefined;
    readonly judges?: Judges | undefined;
};

// invariant: the brick gives its calls through the same API an extension does, and reaches for nothing it is not
// handed. With no port, a plan with an admin step is refused; a file is named as `sourced` reads it, so with no
// Library a Library name is no file. Handed the read of a machine's rows, `machinefile list` carries them and their
// verdict; with none it carries neither.
export function composed(given: Composed): Extension {
    const { journal, judges, keys, library, project, root } = given;
    const machinefiles = new Machinefiles(sourced(projectOf(project), library), keys, root);
    return {
        name: 'machinefile',
        summary: 'The file that declares a machine, read key by key, planned and applied.',
        grants: [runOnMachine],
        calls: callsOf(machinefiles, judges),
        pages: [
            {
                id: 'machinefile',
                title: 'Machinefile',
                icon: checklistIcon,
                order: 2,
                pattern: object,
                answers: planOf.name,
                acts: [apply.name],
                blocks: plan,
                emptyWhen: [followsNone],
            },
        ],
        checks: [{ name: 'nightly', read: needed }],
        jobs: [
            {
                acts: { bound: nightBound },
                name: 'nightly',
                run: async (context, machine, at) => {
                    await machinefiles.nightly(withheld(context), machine, at, telling(journal));
                },
            },
        ],
        histories,
    };
}

// value: the brick composed from what it is handed one by one, its listing carrying no row.
export function compose(
    project: Door,
    keys: readonly Key[],
    root: Root | undefined,
    library?: Library,
): Extension {
    return composed({ keys, library, project, root });
}

// value: each key a file declares, its chain resolved, read with no machine in mind: what a brick that reads a key of
// the file, and owns it, is handed. This brick names none. A file is named by a Library name, which library reads, or
// by a path below the project's folder `machines/` (`imaging`), as an image is built from it.

export function resolved(
    project: Door,
    library: Library | undefined,
    folder?: (root: string) => Promise<Door>,
): (context: Context, file: string) => Promise<ReadonlyMap<string, string>> {
    return async (context, file) => {
        const [door, path] = await recipeFile(project, folder, file);
        const files = imaging(sourced(projectOf(door), library));
        return await new Machinefiles(files, [], undefined).resolved(context, path);
    };
}

// value: what an image build hands the brick: the files of the project and the Library that name a file, the keys and
// the port of root of an apply, and `open`, which answers the handle of this brick on a machine.
export type Bake = {
    readonly folder?: (root: string) => Promise<Door>;
    readonly project: Door;
    readonly library: Library | undefined;
    readonly keys: readonly Key[];
    readonly root: Root | undefined;
    readonly open: Open;
};

// value: the image phase of a file carried out on a machine: its plan read and run at once, its admin steps authorized
// once, as an apply's are. The file is named as `resolved` reads it.
export function baked(
    given: Bake,
): (context: Context, machine: string, file: string) => Promise<void> {
    return async (context, machine, file) => {
        const [door, path] = await recipeFile(given.project, given.folder, file);
        const files = imaging(sourced(projectOf(door), given.library));
        const machinefiles = new Machinefiles(files, given.keys, given.root);
        const opened = await given.open(context, machine);
        await machinefiles.bake(context, opened, path);
    };
}

// value: what a create `--from` a file is handed (ADR-029, I1), over what an image build is handed, read as `compose`
// reads: each key the file declares, its chain resolved with no machine in mind, where its defaults are read, the file
// refused there when the machine could not follow it, so it makes nothing; and the file followed by the machine once
// made, as `machinefile follow` follows it, through the handle `open` answers, the hour of its nightly update left as
// the machine had it.
function instancing(given: Bake): {
    readonly follow: (context: Context, machine: string, file: string) => Promise<void>;
    readonly resolved: (context: Context, file: string) => Promise<ReadonlyMap<string, string>>;
} {
    const files = sourced(projectOf(given.project), given.library);
    const machinefiles = new Machinefiles(files, given.keys, given.root);
    return {
        follow: async (context, machine, file) => {
            const opened = await given.open(context, machine);
            const input = { machinefile: file, nightly: null, 'no-nightly': '' };
            await machinefiles.follow(context, opened, input);
        },
        resolved: async (context, file) =>
            followable(await machinefiles.resolved(context, file), ownersOf(given.keys)),
    };
}

// value: what the file a machine follows declares under one key, read through the handle of this brick on that
// machine, which `open` answers: the file's name and the document under the key, empty when it says none; follows is
// false for a machine that follows no file. The key is the asker's: this brick names none, and the asker says whether
// it reads the key by its leaves (`leaves`), each from the nearest file of the chain that writes it. The file is read
// as `compose` reads it.
export function declared(
    project: Door,
    open: Open,
    library?: Library,
): (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]> {
    const machinefiles = new Machinefiles(sourced(projectOf(project), library), [], undefined);
    return async (context, machine, key, leaves = false) => {
        const opened = await open(context, machine);
        const read = leaves ? { leafed: new Set([key]) } : undefined;
        return await machinefiles.declared(context, opened, key, read);
    };
}

// value: `declared` over this brick's own handle, opened by the core's `open`, reading as `compose` reads.
export function followed(
    project: Door,
    open: (extension: Extension) => Open,
    library?: Library,
): ReturnType<typeof declared> {
    return declared(project, open(compose(project, [], undefined, library)), library);
}

// value: what the fleet is handed of the brick: an image's bake, and what a create `--from` a file reads.
export function forFleet(given: Bake): {
    readonly bake: ReturnType<typeof baked>;
    readonly instances: ReturnType<typeof instancing>;
} {
    return { bake: baked(given), instances: instancing(given) };
}
