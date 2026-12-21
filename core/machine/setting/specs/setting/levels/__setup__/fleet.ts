import { newMachine } from '../../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../../extension/machine.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { Effect } from '../../../../../../plugin/plugin.ts';
import type { Shelf } from '../../../../composition.ts';
import { composed } from '../../../../composition.ts';
import { atHome, awake, wallpaper } from '../../__setup__/proofs.ts';
import { Store } from '../../__setup__/shelf.adapter.ts';

export function fleet(
    guest = 'dev',
    prior?: { readonly values: Store; readonly memory: ReturnType<typeof inProcess> },
    declarations?: Shelf,
) {
    const values =
        prior?.values ??
        new Store(
            { name: 'timezone', values: ['utc', 'paris'] },
            { name: 'private', values: [], hidden: true },
        );
    const memory = prior?.memory ?? inProcess();
    const stopped = new Set<string>();
    const files = new Map<string, string>();
    const opened: string[] = [];
    const part = composed(declarations ?? values, values, undefined, {
        given: [
            awake,
            wallpaper,
            ...['private', 'public'].map(
                (name) => new Effect({ name, thisMac: true, set: () => [] }),
            ),
        ],
        local: {
            memory,
            names: async () => await Promise.resolve([thisMac, guest, 'lab']),
            born: async (_context, name) => await Promise.resolve(name),
            stopped: async (_context, name) => await Promise.resolve(stopped.has(name)),
            wanted: async (_context, name) => {
                opened.push(name);
                return await Promise.resolve(files.get(name) ?? '');
            },
            open: (extension) => async (_context, name) =>
                await Promise.resolve(name === guest ? dev : newMachine(name, extension)),
        },
    });
    const mac = newMachine(thisMac, part);
    const dev = newMachine(guest, part)
        .answer('', 0, ...atHome('paint', 'blue'))
        .answer('', 0, ...atHome('paint', 'red'));
    return { part, mac, dev, values, stopped, files, memory, opened };
}

export function seen(question: string): string {
    return /--seen (?<digest>[a-f0-9]{16})/u.exec(question)?.groups?.digest ?? 'missing';
}

export async function confirmed(target: ReturnType<typeof newMachine>, ...args: string[]) {
    const question = await target.command('settings', 'unset', ...args);
    return await target.command('settings', 'unset', ...args, '--yes', '--seen', seen(question[2]));
}
