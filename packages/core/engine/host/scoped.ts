import type { Extension, Grant } from '../../extension/extension.ts';
import {
    homeFiles,
    hostFiles,
    keepRunning,
    runAsRoot,
    runOnMachine,
} from '../../extension/extension.ts';
import type { Home, Machine } from '../../extension/machine.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Values } from '../../extension/vocabulary.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { homeless } from './home.ts';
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

// invariant: the configuration an extension is handed holds the keys of the section it declares alone, whatever the
// machine resolved beside them.
function configurationOf(e: Extension, machine: Machine): Values {
    const keys = new Set((e.configuration?.keys ?? []).map((one) => one.name));
    return new Map([...machine.configuration()].filter(([key]) => keys.has(key)));
}

// invariant: a home is reached by an extension that declares the grant `host-files` alone: This Mac's through the door
// of its files, a guest's through its own commands, and any other machine is refused before it is asked.
async function homeOf(e: Extension, machine: Machine, context: Context): Promise<Home> {
    const refusal = granted(e, hostFiles);
    if (refusal !== undefined) {
        throw refusal;
    }
    if (machine.name() !== thisMac && !machine.guest()) {
        throw homeless.of(machine.name());
    }
    return await machine.home(context);
}

// invariant: a file of a home and a program of it are reached by what the extension declares, each name of many as one is.
function homeReach(
    e: Extension,
    machine: Machine,
): Pick<Machine, 'installed' | 'installedEach' | 'read' | 'readEach' | 'remove'> {
    return {
        installed: async (context, path) =>
            await after(granted(e, homeFiles), async () => await machine.installed(context, path)),
        read: async (context, folder, name) =>
            await after(
                homed(e, folder, name),
                async () => await machine.read(context, folder, name),
            ),
        installedEach: async (context, paths) =>
            await after(
                granted(e, homeFiles),
                async () => await machine.installedEach(context, paths),
            ),
        readEach: async (context, folder, names) => {
            const refusal = names.map((name) => homed(e, folder, name)).find(Boolean);
            return await after(refusal, async () => await machine.readEach(context, folder, names));
        },
        remove: async (context, folder, name) => {
            await after(homed(e, folder, name), async () => {
                await machine.remove(context, folder, name);
            });
        },
    };
}

// invariant: the handle an extension is given reaches what its grants declare, and nothing else.
export function scoped(e: Extension, machine: Machine): Machine {
    const { mac, stopped } = machine;
    return {
        ...(mac === undefined ? {} : { mac: async (context) => scoped(e, await mac(context)) }),
        ...(stopped === undefined ? {} : { stopped: async (context) => await stopped(context) }),
        address: async (context, name) =>
            await after(granted(e, runOnMachine), async () => await machine.address(context, name)),
        configuration: () => configurationOf(e, machine),
        engine: () => machine.engine(),
        facts: () => machine.facts(),
        guest: () => machine.guest(),
        mark: (input) => machine.mark(input),
        name: () => machine.name(),
        now: () => machine.now(),
        turn: async (context, on) => await machine.turn(context, on),
        fileNaming: async (context) => await machine.fileNaming(context),
        turnedHere: async (context) => await machine.turnedHere(context),
        turnedOn: async (context) => await machine.turnedOn(context),
        upheld: async (context, keep) =>
            await after(granted(e, keepRunning), async () => await machine.upheld(context, keep)),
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
        home: async (context) => await homeOf(e, machine, context),
        ...homeReach(e, machine),
        remember: async (context, history, document) => {
            keeps(e, history);
            await machine.remember(context, history, document);
        },
        root: async (context, name) =>
            await after(rootRefusal(e, name), async () => await machine.root(context, name)),
        run: async (context, ...command) =>
            await after(
                granted(e, runOnMachine),
                async () => await machine.run(context, ...command),
            ),
        runGiven: async (context, input, ...command) =>
            await after(
                granted(e, runOnMachine),
                async () => await machine.runGiven(context, input, ...command),
            ),
    };
}
