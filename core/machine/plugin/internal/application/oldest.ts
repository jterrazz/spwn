import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { nodeTooOld } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { older, pinnedOlder } from '../domain/older.ts';
import { unchosen } from '../domain/versioned.ts';
import { quoted } from '../domain/written.ts';
import { finding } from './finding.ts';
import type { Found } from './finding.ts';
import type { Act } from './planning.ts';
import type { Chosen } from './reading.ts';
import type { Policies } from './resolving.ts';
import type { Waiting } from './system.ts';

type Given = {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly policies?: Policies | undefined;
    readonly wait: Waiting;
};

// value: the plugin of a plan that needs the newest Node, and the version it needs.
type Need = { readonly plugin: string; readonly oldest: string };

function mostOf({ acts, chosen }: Given): Need | undefined {
    const planned = new Set(acts.map((act) => act.plugin));
    return chosen
        .flatMap(({ manifest, name }) => {
            const oldest = manifest.needs?.node;
            return oldest === undefined || !planned.has(name) ? [] : [{ oldest, plugin: name }];
        })
        .reduce<Need | undefined>(
            (most, one) => (most && older(one.oldest, most.oldest) !== false ? most : one),
            undefined,
        );
}

// value: the plugin of a plan that gives Node.
function giving(chosen: readonly Chosen[]): Chosen | undefined {
    return chosen.find((one) => one.manifest.provides?.includes('node') === true);
}

const inFile = (name: string): string =>
    `Write \`{ name: '${name}', via: mise }\` under \`plugins:\` in the Machinefile`;

// value: what a person types to have a newer Node, by who put there the one that is found.
function wayOut(machine: Machine, node: Chosen | undefined, at: string, { oldest }: Need): string {
    const by = node?.method === undefined ? '' : way(node.method);
    const here = machine.name() === thisMac;
    const on = here ? '' : ` --on ${machine.name()}`;
    const its = here ? '' : ` on ${machine.name()}`;
    if (at.includes('/.nvm/')) {
        return `Run \`nvm install ${oldest} && nvm alias default ${oldest}\`${its}`;
    }
    if (by === 'apt') {
        const name = node?.name ?? '';
        return `Run \`${program} plugins install ${name} @spwn/mise${on} && ${program} plugins move ${name} --to mise${on}\``;
    }
    if (machine.guest() && at === '/usr/bin/node') {
        return `Run \`sudo apt-get remove nodejs\`${its}`;
    }
    if (by === 'brew') {
        return `Run \`brew upgrade node\`${its}`;
    }
    return by === 'mise' && /\/(?:shims|\.local\/bin)\/node$/u.test(at)
        ? `Run \`${program} plugins update ${node?.name ?? ''}${on}\``
        : 'Spwn did not install it and leaves it: update it the way it was installed, or remove it';
}

function refused({ oldest, plugin }: Need, but: string, out: string): Error {
    return nodeTooOld.of(`${plugin} needs Node ${oldest} or newer, and ${but}. ${out}`);
}

// value: whether the plan installs a Node, which it refuses when that one is too old or its version cannot be read. The
// version of a machine that does not exist yet is not known: its own plan reads it.
function brings(node: Chosen | undefined, given: Given, need: Need): boolean {
    const act = given.acts.find(
        (one) => one.plugin === node?.name && (one.exact ?? one.later) !== undefined,
    );
    if (node === undefined || act === undefined) {
        return false;
    }
    const pin = /@(?<pin>[^@/]+)$/u.exec(act.later?.name ?? '')?.groups?.pin;
    const version = act.exact?.version ?? pin ?? unchosen;
    if (version === unchosen) {
        return true;
    }
    const old = act.exact ? older(version, need.oldest) : pinnedOlder(version, need.oldest);
    if (old !== false) {
        const what = old === undefined ? ', a version Spwn cannot read' : '';
        throw refused(need, `the plan installs ${quoted(version)}${what}`, inFile(node.name));
    }
    return true;
}

function said(machine: Machine, { at, version }: Found): string {
    const where = `${machine.name()} has`;
    return version === ''
        ? `${where} one at ${quoted(at)} that does not say its version`
        : `${where} ${quoted(version.replace(/^v/u, ''))} at ${quoted(at)}`;
}

// invariant: a plugin that says the oldest Node it runs on is never installed beside an older one: the plan refuses
// before anything runs, by the oldest of those the shells of the machine find, since any of them may start the program.
// A version Spwn cannot read, or no Node at all, refuses as an older one does.
export async function oldEnough(
    context: Context,
    machine: Machine,
    given: Given,
): Promise<readonly string[]> {
    const need = mostOf(given);
    const node = giving(given.chosen);
    if (need === undefined || brings(node, given, need)) {
        return [];
    }
    const { answered, found } = await finding(context, machine, 'node', given.wait);
    const bad = found.find((one) => older(one.version, need.oldest) !== false);
    if (bad !== undefined) {
        const pinned = given.policies?.pins.has(node?.name ?? '') === true;
        const out = pinned ? inFile(node?.name ?? '') : wayOut(machine, node, bad.at, need);
        throw refused(need, said(machine, bad), out);
    }
    if (found.length === 0) {
        const none = `no shell of ${machine.name()} finds one`;
        throw refused(need, none, 'Open a terminal there and check that `node --version` answers');
    }
    return answered
        ? []
        : [
              `${need.plugin}: the account's own shell did not answer, so Spwn did not read which Node a terminal finds; it needs ${need.oldest} or newer`,
          ];
}
