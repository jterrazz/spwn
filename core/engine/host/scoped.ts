import type { Extension, Grant } from '../../extension/extension.ts';
import { homeFiles, hostFiles, runAsRoot, runOnMachine } from '../../extension/extension.ts';
import type { Machine } from '../../extension/machine.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { notGranted } from './modes.ts';
import { plan } from './root.ts';

function granted(e: Extension, grant: Grant): FailureError | undefined {
    return (e.grants ?? []).includes(grant) ? undefined : notGranted.of(`${e.name}: ${grant}`);
}

async function after<T>(refusal: FailureError | undefined, reach: () => Promise<T>): Promise<T> {
    if (refusal !== undefined) {
        throw refusal;
    }
    return await reach();
}

// value: how many documents a history keeps, as its extension declared it; one it did not declare is refused.
export function keeps(e: Extension, history: string): number {
    const declared = (e.histories ?? []).find((one) => one.name === history);
    if (declared === undefined) {
        throw notGranted.of(`${e.name}: the history ${history}`);
    }
    return declared.keeps;
}

// invariant: a file of the home is reached only by an extension with the grant `home-files`, in a folder it names in
// `home`, and by a name that is one plain name, never a path: anything else is refused before the door is asked.
function homed(e: Extension, folder: string, name: string): FailureError | undefined {
    const plain = name !== '' && name !== '.' && name !== '..' && !/[/\\\0]/u.test(name);
    return (
        granted(e, homeFiles) ??
        ((e.home ?? []).includes(folder)
            ? undefined
            : notGranted.of(`${e.name}: the folder of the home ${folder}`)) ??
        (plain
            ? undefined
            : notGranted.of(`${e.name}: the name ${JSON.stringify(name)}, which is no plain name`))
    );
}

// invariant: a plan is checked before the port is asked: an extension without the grant, or a plan it does not
// declare in `admin`, is refused, and the owner is asked nothing.
function rootRefusal(e: Extension, name: string): FailureError | undefined {
    return (
        granted(e, runAsRoot) ??
        (plan(e, name) === undefined
            ? notGranted.of(`${e.name}: the admin plan ${name}`)
            : undefined)
    );
}

// invariant: the handle an extension is given reaches what its grants declare, and nothing else.
export function scoped(e: Extension, machine: Machine): Machine {
    return {
        configuration: () => machine.configuration(),
        engine: () => machine.engine(),
        guest: () => machine.guest(),
        name: () => machine.name(),
        released: () => machine.released(),
        turn: async (context, on) => await machine.turn(context, on),
        turnedOn: async (context) => await machine.turnedOn(context),
        entries: async (context, kind) =>
            await after(
                (e.kinds ?? []).some((one) => one.name === kind)
                    ? undefined
                    : notGranted.of(`${e.name}: the kind ${kind}`),
                async () => await machine.entries(context, kind),
            ),
        history: async (context, history) => {
            keeps(e, history);
            return await machine.history(context, history);
        },
        home: async (context) =>
            await after(granted(e, hostFiles), async () => await machine.home(context)),
        installed: async (context, path) =>
            await after(granted(e, homeFiles), async () => await machine.installed(context, path)),
        read: async (context, folder, name) =>
            await after(
                homed(e, folder, name),
                async () => await machine.read(context, folder, name),
            ),
        remember: async (context, history, document) => {
            keeps(e, history);
            await machine.remember(context, history, document);
        },
        remove: async (context, folder, name) => {
            await after(homed(e, folder, name), async () => {
                await machine.remove(context, folder, name);
            });
        },
        root: async (context, name) =>
            await after(rootRefusal(e, name), async () => await machine.root(context, name)),
        run: async (context, ...command) =>
            await after(
                granted(e, runOnMachine),
                async () => await machine.run(context, ...command),
            ),
    };
}
