import { compares } from '../../../../extension/filed.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Needs } from '../../../../plugin/needs.ts';
import type { Install } from '../../contract/documents.ts';
import { browserless, browsers, noBrowser } from '../domain/browsed.ts';
import { probing } from './foreseeing.ts';
import { onMachine } from './oldest.ts';
import type { Act, Notice } from './planning.ts';
import type { Chosen } from './reading.ts';
import { osOf } from './system.ts';
import type { Waiting } from './system.ts';

type Given = {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly records: readonly Install[];
    readonly wait: Waiting;
};

type Brings = NonNullable<Needs['browser']>;

const arms = new Set(['aarch64', 'arm64']);

// value: the plugin that brings a browser to this machine, none where the plugin names none for its system.
async function bringerOf(
    context: Context,
    machine: Machine,
    brings: Brings,
    wait: Waiting,
): Promise<string | undefined> {
    const os = await osOf(context, machine, wait).catch(() => undefined);
    if (os === 'macos') {
        return brings.macos;
    }
    return os === 'linux' && arms.has(machine.facts().arch) ? brings['linux-arm64'] : undefined;
}

// value: whether this plan or the machine's own records bring a browser: a plugin that is known to, or one that gives
// a command a browser is found by.
function brought({ chosen, records }: Given, brings: Brings): boolean {
    const plugins = new Set([brings['linux-arm64'], brings.macos]);
    const commands = new Set(browsers.map(([, name]) => name));
    return (
        records.some(({ plugin }) => plugins.has(plugin)) ||
        chosen.some(
            ({ manifest, name }) =>
                plugins.has(name) || (manifest.provides ?? []).some((one) => commands.has(one)),
        )
    );
}

// invariant: a tool that drives a browser installs on a machine with none, and says so with the command that adds one:
// it never installs one nobody asked for. Only a machine that answers that none is there is said to have none, and a
// listing and the night, which read no such sentence, ask it nothing.
export async function browsing(
    context: Context,
    machine: Machine,
    given: Given,
): Promise<readonly Notice[]> {
    const drives = given.chosen.flatMap(({ manifest, name }) => {
        const brings = manifest.needs?.browser;
        const coming = given.acts.some(({ plugin }) => plugin === name);
        return brings === undefined || !coming || brought(given, brings) ? [] : [{ brings, name }];
    });
    if (drives.length === 0 || compares(context) || isWithheld(context)) {
        return [];
    }
    const asked = ['/bin/sh', '-c', probing, 'sh', ...browsers.flat()];
    const ran = await machine.run(context, ...asked).catch(() => undefined);
    if (ran?.exit !== 0 || !browserless(ran.output)) {
        return [];
    }
    const all: Notice[] = [];
    for (const { brings, name } of drives) {
        const by = await bringerOf(context, machine, brings, given.wait);
        const add =
            by === undefined
                ? undefined
                : `${program} plugins install ${by}${onMachine(machine.name())}`;
        all.push({ plugin: name, says: noBrowser(name, machine.name(), add) });
    }
    return all;
}
