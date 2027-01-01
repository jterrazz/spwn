import type { Files as Door } from '../../engine/system/contract/files.ts';
import { defineCall } from '../../extension/bind.ts';
import type { Call } from '../../extension/command.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import type { Key } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { checklistIcon, object } from '../../extension/page.ts';
import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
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
import { showOf } from './contract/showing.ts';
import type { Seer } from './internal/application/foreseeing.ts';
import type { Judges } from './internal/application/gateway/judges.ts';
import type { Pieces } from './internal/application/gateway/pieces.ts';
import type { Root } from './internal/application/gateway/root.ts';
import { histories } from './internal/application/histories.ts';
import { coveredBy, instancing, previewing, showingOf } from './internal/application/instancing.ts';
import { Machinefiles } from './internal/application/machinefile.ts';
import { ending } from './internal/application/presses.ts';
import { rowed } from './internal/application/rowed.ts';
import type { Showing } from './internal/application/showing.ts';
import { imaging, projectOf, recipeFile, sourced } from './internal/infrastructure/files/files.ts';
import type { Library, Placed } from './internal/infrastructure/files/files.ts';
import { plan } from './internal/infrastructure/page/plan.ts';

export { foreseeing } from './internal/application/instancing.ts';
export { placed } from './internal/infrastructure/files/files.ts';
export type { Library } from './internal/infrastructure/files/files.ts';
export type { Root } from './internal/application/gateway/root.ts';
export type { Pieces } from './internal/application/gateway/pieces.ts';
export type { Judges } from './internal/application/gateway/judges.ts';

// value: the machine of a name, through the handle of this brick there.
type Open = (context: Context, machine: string) => Promise<Machine>;

function callsOf(machinefiles: Machinefiles, judges: Judges | undefined): readonly Call[] {
    return [
        defineCall({
            declaration: planOf,
            run: async (context, machine, input) =>
                await machinefiles.plan(context, machine, input),
        }),
        defineCall({
            declaration: apply,
            plan: async (context, machine, input) =>
                await machinefiles.foreseeing(machine).apply(context, input),
            run: async (context, machine, input) =>
                await machinefiles.apply(context, machine, input),
        }),
        defineCall({
            declaration: update,
            plan: async (context, machine, input) =>
                await machinefiles.foreseeing(machine).update(context, input),
            run: async (context, machine, input) =>
                await machinefiles.update(context, machine, input),
        }),
        defineCall({
            declaration: diffOf,
            run: async (context, machine, input) =>
                await machinefiles.diff(context, machine, input),
        }),
        defineCall({
            declaration: follow,
            plan: async (context, machine, input) =>
                await machinefiles.foreseeing(machine).follow(context, input),
            run: async (context, machine, input) =>
                await machinefiles.follow(context, machine, input),
        }),
        defineCall({
            declaration: unfollow,
            run: async (context, machine) => await machinefiles.unfollow(context, machine),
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
// machine's rows, the overview's.
export type Composed = {
    readonly project: Placed;
    readonly keys: readonly Key[];
    readonly root: Root | undefined;
    readonly library?: Library | undefined;
    readonly judges?: Judges | undefined;
    readonly seer?: Seer | undefined;
};

// invariant: the brick gives its calls through the same API an extension does, and reaches for nothing it is not
// handed. With no port, a plan with an admin step is refused; a file is named as `sourced` reads it, so with no
// Library a Library name is no file. Handed the read of a machine's rows, `machinefile list` carries them and their
// verdict; with none it carries neither.
export function composed(given: Composed): Extension {
    const { judges, keys, library, project, root, seer } = given;
    const files = { ...sourced(projectOf(project), library), real: project.real };
    const machinefiles = new Machinefiles(files, keys, root);
    return {
        name: 'machinefile',
        summary: 'The file that declares a machine, read key by key, planned and applied.',
        grants: [runOnMachine],
        calls: [
            ...ending(callsOf(machinefiles, judges), seer?.presses),
            ...coveredBy(files, keys, seer),
        ],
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
    // value: the file of the Library a name says; with none, a composition names its pieces and opens none.
    readonly piece?: Pieces | undefined;
    readonly seer?: Seer | undefined;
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

// value: what the fleet is handed of the brick: an image's bake, the files read with no machine, and what a create
// `--from` a file reads; and how a file stands for who would change it.
export function forFleet(given: Bake): {
    readonly bake: ReturnType<typeof baked>;
    readonly calls: readonly Handler[];
    readonly instances: ReturnType<typeof instancing>;
    readonly judged: Showing['judged'];
} {
    const files = sourced(projectOf(given.project), given.library);
    const { keys, piece: pieces, seer } = given;
    const showing = showingOf(files, keys, { pieces, seer });
    return {
        bake: baked(given),
        calls: [
            ...previewing(files, keys, seer),
            bind(showOf, async (context, input) => await showing.show(context, input.machinefile)),
        ],
        instances: instancing(files, given),
        judged: async (context, file) => await showing.judged(context, file),
    };
}

export type Judged = ReturnType<typeof forFleet>['judged'];

// invariant: a file is judged by the keys of the parts, which stand after what they are handed.
export function judgedBy(builds: { readonly by?: { readonly judged: Judged } }): Judged {
    return async (...asked) => {
        if (builds.by === undefined) {
            throw new Error('a Machinefile was judged before the parts of the program stood');
        }
        return await builds.by.judged(...asked);
    };
}
