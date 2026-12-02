import type { Files as Door } from '../../engine/system/contract/files.ts';
import { bind } from '../../extension/bind.ts';
import type { Extension } from '../../extension/extension.ts';
import { runOnMachine } from '../../extension/extension.ts';
import type { Key } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { checklistIcon, object } from '../../extension/page.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { applies, follows, nights } from './contract/documents.ts';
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
import type { Root } from './internal/application/gateway/root.ts';
import { Machinefiles } from './internal/application/machinefile.ts';
import { projectOf, sourced } from './internal/infrastructure/files/files.ts';
import type { Library } from './internal/infrastructure/files/files.ts';
import { plan } from './page/plan.ts';

export type { Library } from './internal/infrastructure/files/files.ts';
export type { Root } from './internal/application/gateway/root.ts';

// value: the machine of a name, through the handle of this brick there.
type Open = (context: Context, machine: string) => Promise<Machine>;

// invariant: the brick gives its calls through the same API an extension does, and is handed every key the program
// was given, the files of the project, through the door below its folder, and the port of root of each machine; it
// reaches for none of them. With no port, a plan with an admin step is refused.
export function compose(project: Door, keys: readonly Key[], root: Root | undefined): Extension {
    const machinefiles = new Machinefiles(projectOf(project), keys, root);
    return {
        name: 'machinefile',
        summary: 'The file that declares a machine, read key by key, planned and applied.',
        grants: [runOnMachine],
        calls: [
            bind(
                planOf,
                async (context, machine, input) => await machinefiles.plan(context, machine, input),
            ),
            bind(
                apply,
                async (context, machine, input) =>
                    await machinefiles.apply(context, machine, input),
            ),
            bind(
                update,
                async (context, machine, input) =>
                    await machinefiles.update(context, machine, input),
            ),
            bind(
                diffOf,
                async (context, machine, input) => await machinefiles.diff(context, machine, input),
            ),
            bind(
                follow,
                async (context, machine, input) =>
                    await machinefiles.follow(context, machine, input),
            ),
            bind(
                unfollow,
                async (context, machine) => await machinefiles.unfollow(context, machine),
            ),
            bind(
                validate,
                async (context, machine, input) =>
                    await machinefiles.validate(context, machine, input),
            ),
            bind(
                explain,
                async (context, machine, input) =>
                    await machinefiles.explain(context, machine, input),
            ),
            bind(list, async (context, machine) => await machinefiles.list(context, machine)),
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
            },
        ],
        jobs: [
            {
                name: 'nightly',
                run: async (context, machine, at) => {
                    await machinefiles.nightly(context, machine, at);
                },
            },
        ],
        histories: [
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
                name: nights,
                description:
                    'The last night the nightly update of a followed Machinefile took, and the hour it was set to then.',
                keeps: 1,
            },
        ],
    };
}

// value: each key a file declares, its chain resolved, read with no machine in mind: what a brick that reads a key of
// the file, and owns it, is handed. This brick names none. A file is named by a path of the project or by a Library
// name, which library reads.
export function resolved(
    project: Door,
    library: Library | undefined,
): (context: Context, file: string) => Promise<ReadonlyMap<string, string>> {
    const machinefiles = new Machinefiles(sourced(projectOf(project), library), [], undefined);
    return async (context, file) => await machinefiles.resolved(context, file);
}

// value: the image phase of a file carried out on a machine, through the handle of this brick there, which `open`
// answers, with the keys and the port of root of an apply: its plan read and run at once, its admin steps authorized
// once, as an apply's are. The file is named as `resolved` reads it.
export function baked(
    project: Door,
    library: Library | undefined,
    keys: readonly Key[],
    root: Root | undefined,
    open: Open,
): (context: Context, machine: string, file: string) => Promise<void> {
    const machinefiles = new Machinefiles(sourced(projectOf(project), library), keys, root);
    return async (context, machine, file) => {
        await machinefiles.bake(context, await open(context, machine), file);
    };
}

// value: what the file a machine follows declares under one key, read through the handle of this brick on that
// machine, which `open` answers: the file's name and the document under the key, empty when it says none; follows is
// false for a machine that follows no file. The key is the asker's: this brick names none.
export function declared(
    project: Door,
    open: Open,
): (
    context: Context,
    machine: string,
    key: string,
) => Promise<readonly [file: string, wanted: string, follows: boolean]> {
    const machinefiles = new Machinefiles(projectOf(project), [], undefined);
    return async (context, machine, key) =>
        await machinefiles.declared(context, await open(context, machine), key);
}
