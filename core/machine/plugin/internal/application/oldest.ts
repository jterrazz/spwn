import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { nodeTooOld } from '../../contract/modes.ts';
import { older, pinnedOlder } from '../domain/aged.ts';
import { way } from '../domain/method.ts';
import { dpkgQuery } from '../domain/pathed.ts';
import { unchosen } from '../domain/versioned.ts';
import { quoted } from '../domain/written.ts';
import { finding } from './finding.ts';
import type { Found } from './finding.ts';
import type { Act } from './planning.ts';
import type { Chosen } from './reading.ts';
import type { Policies } from './resolving.ts';
import { probed } from './system.ts';
import type { Waiting } from './system.ts';

type Given = {
    readonly acts: readonly Pick<Act, 'exact' | 'later' | 'plugin'>[];
    readonly chosen: readonly Chosen[];
    readonly policies?: Policies | undefined;
    readonly wait: Waiting;
};

// value: the plugin of a plan that needs the newest Node, and the version it needs.
type Need = { readonly plugin: string; readonly oldest: string };

function mostOf({ acts, chosen }: Given): Need | undefined {
    const planned = new Set(acts.map((act) => act.plugin));
    let most: Need | undefined;
    for (const { manifest, name } of chosen) {
        const oldest = manifest.needs?.node;
        if (
            oldest !== undefined &&
            planned.has(name) &&
            older(most?.oldest ?? '0.0.0', oldest) === true
        ) {
            most = { oldest, plugin: name };
        }
    }
    return most;
}

// value: the plugin of a plan that gives Node.
function giving(chosen: readonly Chosen[]): Chosen | undefined {
    return chosen.find((one) => one.manifest.provides?.includes('node') === true);
}

const pins = ({ policies }: Given, node: Chosen | undefined): boolean =>
    policies?.pins.has(node?.name ?? '') === true;

const inFile = (name: string): string =>
    `Write \`{ name: '${name}', via: mise }\` under \`plugins:\` in the Machinefile`;

const byHand =
    'Spwn did not install it and leaves it: update it the way it was installed, or remove it';

const onMachine = (name: string): string => (name === thisMac ? '' : ` --on ${name}`);

// value: what a person types to have by mise the Node Spwn installed by apt.
function toMise(name: string, node: Chosen): string {
    const on = onMachine(name);
    return `\`${program} plugins install @spwn/mise${on} && ${program} plugins move ${node.name} --to mise${on}\``;
}

// value: the words that take a package of apt away, which only the person types.
const removing = { repair: 'sudo apt-get remove' };

// value: the package of apt that put a file there, by dpkg, which alone knows it: another system, a file of nobody's and a
// package of another name are never guessed.
async function packageOf(
    context: Context,
    machine: Machine,
    at: string,
    wait: Waiting,
): Promise<string | undefined> {
    if (!at.startsWith('/usr/bin/')) {
        return undefined;
    }
    const ran = await probed(context, machine, [dpkgQuery, '-S', at], {
        wait,
    }).catch(() => undefined);
    const owner = /^(?<name>[a-z0-9][a-z0-9+.-]*)(?::[a-z0-9]+)?: /u.exec(ran?.output ?? '');
    return ran?.exit === 0 ? owner?.groups?.name : undefined;
}

type Copy = { readonly at: string; readonly owner: string | undefined };

// value: what a person types to have a newer Node where Homebrew or, for Spwn, mise put this one, none for any other.
function renewing(name: string, node: Chosen | undefined, at: string): string | undefined {
    if (at.startsWith('/opt/homebrew/')) {
        return 'brew upgrade node';
    }
    const mise = node?.method !== undefined && way(node.method) === 'mise';
    return mise && /\/(?:shims|\.local\/bin)\/node$/u.test(at)
        ? `${program} plugins update ${node.name}${onMachine(name)}`
        : undefined;
}

// value: what a person does to have a newer Node, by who put there the one that is found: one of nvm first, since it is
// theirs whatever Spwn keeps, then one of apt, which goes before Spwn moves its own to mise: Ubuntu's takes two packages
// with it, a removal Spwn refuses (Ubuntu 24.04, 2026-12-23).
function wayOut(name: string, node: Chosen | undefined, copy: Copy, { oldest }: Need): string {
    const there = name === thisMac ? '' : ` on ${name}`;
    if (copy.at.includes('/.nvm/')) {
        return `Run \`nvm install ${oldest} && nvm alias default ${oldest}\`${there}`;
    }
    if (copy.owner !== undefined) {
        const own = node?.method !== undefined && way(node.method) === 'apt';
        const then = own ? `, then ${toMise(name, node)}` : '';
        return `Run \`${removing.repair} ${copy.owner}\`${there}${then}`;
    }
    const words = renewing(name, node, copy.at);
    return words === undefined
        ? byHand
        : `Run \`${words}\`${words.startsWith(program) ? '' : there}`;
}

function refused({ oldest, plugin }: Need, but: string, out: string): Error {
    return nodeTooOld.of(`${plugin} needs Node ${oldest} or newer, and ${but}. ${out}`);
}

// value: the version of Node an act installs, the pin of one whose manager comes first, none when nothing says it yet.
function versionOf({ exact, later }: Pick<Act, 'exact' | 'later'>): string | undefined {
    const pin = /@(?<pin>[^@/]+)$/u.exec(later?.name ?? '')?.groups?.pin;
    const version = exact?.version ?? pin;
    return version === unchosen ? undefined : version;
}

// value: whether the plan installs a Node, which it refuses when that one is too old or its version cannot be read. The
// version of a machine that does not exist yet is not known: its own plan reads it. One of apt no file asks for is what
// Spwn installed there before, taken away since.
function brings(name: string, node: Chosen | undefined, given: Given, need: Need): boolean {
    const act = given.acts.find(
        (one) => one.plugin === node?.name && (one.exact ?? one.later) !== undefined,
    );
    if (node === undefined || act === undefined) {
        return false;
    }
    const version = versionOf(act);
    if (version === undefined) {
        return true;
    }
    const old = (act.exact ? older : pinnedOlder)(version, need.oldest);
    if (old !== false) {
        const what = old === undefined ? ', a version Spwn cannot read' : '';
        const again = node.method !== undefined && way(node.method) === 'apt' && !pins(given, node);
        const out = again ? `Run ${toMise(name, node)}` : inFile(node.name);
        throw refused(need, `the plan installs ${quoted(version)}${what}`, out);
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
    if (need === undefined || brings(machine.name(), node, given, need)) {
        return [];
    }
    const { answered, found } = await finding(context, machine, 'node', given.wait);
    const bad = found.find((one) => older(one.version, need.oldest) !== false);
    if (bad !== undefined) {
        const pinned = pins(given, node);
        const owner = await packageOf(context, machine, bad.at, given.wait);
        const out = pinned
            ? inFile(node?.name ?? '')
            : wayOut(machine.name(), node, { at: bad.at, owner }, need);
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
