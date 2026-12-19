import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { document, field, ownHome } from './differential.ts';
import { summed } from './unvarying.ts';

function sha(text: string): string {
    return createHash('sha256').update(text, 'latin1').digest('hex');
}

// value: the sha256 of a file as `summed` reads it, its home written `ownHome`.
function content(path: string, home: string): string {
    return sha(summed(path, home, ownHome));
}

// value: every entry under a home once its engine ended: its path from the home, its kind and its mode, and for a file
// the sum of its content, sorted.
export function tree(home: string): readonly string[] {
    const found: string[] = [];
    const walk = (folder: string): void => {
        for (const name of readdirSync(folder)) {
            const path = join(folder, name);
            const stat = lstatSync(path);
            const kind = stat.isDirectory()
                ? 'folder'
                : stat.isSymbolicLink()
                  ? 'link'
                  : stat.isSocket()
                    ? 'socket'
                    : 'file';
            const sum = kind === 'file' ? ` ${content(path, home)}` : '';
            found.push(
                `${relative(home, path)} ${kind} ${(stat.mode % 0o1_0000).toString(8)}${sum}`,
            );
            if (stat.isDirectory()) {
                walk(path);
            }
        }
    };
    walk(home);
    return found.toSorted();
}

// value: what a world of fake systems kept of an engine once it ended: each program the engine ran, and the kit's last
// state, each with the world's folder and home written as the recording writes them.
export type Settled = { readonly ran: readonly string[]; readonly state: string };

// value: the folder of a world as a recording writes it.
export const ownWorld = '<world of the proof>';

// invariant: a world is read before it is closed: its kit's last state from `bin.json`, then what its programs ran,
// each named with its home and its folder as the recording names them.
export function settledWorld(world: {
    readonly close: () => { readonly ran: readonly string[] };
    readonly folder: string;
    readonly home: string;
}): Settled {
    const placed = (text: string): string =>
        text.replaceAll(world.home, ownHome).replaceAll(world.folder, ownWorld);
    const text = readFileSync(join(world.folder, 'bin.json'), 'utf8');
    const state = JSON.stringify(field(document(text), 'state'));
    return { ran: world.close().ran.map(placed), state: placed(state) };
}

function readOf(run: string, reads: readonly string[]): boolean {
    const said = run.slice((run.split(' ', 1)[0] ?? '').lastIndexOf('/') + 1);
    return reads.some((read) => said === read || said.startsWith(`${read} `));
}

// invariant: two engines settle alike when they ran the same programs in the same order and left the kit in the same
// state; a read `reads` names, `<program> <verb>`, changes nothing and is compared by presence (amendment 108 (a)). The
// row that names them says the port asks them fewer times than the oracle: once it asks them as often or more often,
// the row lets through a difference no engine makes, and is stale.
export function settledAlike(
    oracle: Settled,
    port: Settled,
    reads: readonly string[] = [],
): readonly string[] {
    const [theirs, ours] = [oracle.ran, port.ran].map((ran) => ({
        asked: [...new Set(ran.filter((run) => readOf(run, reads)))].toSorted().join('; '),
        changed: ran.filter((run) => !readOf(run, reads)).join('; '),
        count: ran.filter((run) => readOf(run, reads)).length,
    }));
    const none = { asked: '', changed: '', count: 0 };
    const [them, us] = [theirs ?? none, ours ?? none];
    return [
        ...(reads.length === 0 || us.count < them.count
            ? []
            : [
                  `a row of the settled world lets the reads [${reads.join(', ')}] be asked fewer times by the port, which asked them ${String(us.count)} times where the oracle asked ${String(them.count)}: the row is stale`,
              ]),
        ...(them.changed === us.changed
            ? []
            : [`the oracle ran [${them.changed}], the port ran [${us.changed}]`]),
        ...(them.asked === us.asked
            ? []
            : [`the oracle asked its hypervisor [${them.asked}], the port asked [${us.asked}]`]),
        ...(oracle.state === port.state
            ? []
            : [`the oracle left the kit in ${oracle.state}, the port in ${port.state}`]),
    ];
}
