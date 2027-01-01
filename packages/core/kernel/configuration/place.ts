import { baked, channels } from '../program/channels.ts';
import type { Channel } from '../program/channels.ts';

// value: the names a program owns on a computer, drawn from its channel's three words: the name of its app, its id, the
// command it answers to, the folder it keeps its files under in each root the system gives it, the service its secrets
// are kept under in the keychain, and what the names of its machines end with in the owner's ssh: nothing for the
// release, `.` and the channel's word for any other, so two channels' machines of one name are two hosts.
export type Place = {
    readonly app: string;
    readonly hosts: string;
    readonly id: string;
    readonly keychain: string;
    readonly leaf: string;
    readonly program: string;
};

export function placeOf(channel: Channel): Place {
    const { app, id, leaf: named } = channels[channel];
    return {
        app,
        hosts: channel === 'release' ? '' : `.${channel}`,
        id,
        keychain: id,
        leaf: named,
        program: named,
    };
}

// value: the names of this program, drawn from the channel its build baked in.
export const here = placeOf(baked);
export const { app, hosts, id, keychain, leaf } = here;
export const { program } = here;

// value: the socket its engine answers on inside the folder of its state, the lock that says which engine holds that
// socket, and the folder inside the folder of its data that holds the machines its engine runs, each the same name in
// every channel's own folder.
export const socket = 'engine.sock';
export const lock = 'engine.lock';
export const machines = 'vms';

// value: the folder a guest's own state holds the socket of its door in, which leads to the engine of its Mac. An
// engine keeps its native library in a folder of that name too, so neither says that a computer is a guest.
export const door = 'door';

// value: whether this program is the one laid in a machine, `bun build --define SPWN_GUEST=true`; no other build and no
// run from the sources has it.
declare const SPWN_GUEST: boolean | undefined;

// invariant: what makes a program a guest's is its build alone, never what a folder of its computer holds: only the
// program Spwn lays in a machine looks for a door, and no Mac and no Linux computer ever does.
export const guest: boolean = typeof SPWN_GUEST === 'boolean' && SPWN_GUEST;

// value: the app tag without its leading v, shared with the engine and its guest programs.
declare const SPWN_VERSION: string | undefined;
export const version = typeof SPWN_VERSION === 'string' ? SPWN_VERSION : 'dev';

// value: the roots the system gives a program in a home, by their path from it: the root of its state first, then of
// its data, its settings and its caches. A folder beside the leaf in the root of state is another program's, and so is
// the folder of its name in each root.
export const roots: readonly string[] = ['.local/state', '.local/share', '.config', '.cache'];

// value: a variable of the environment, or nothing when it is not set.
export type Variable = (name: string) => string | undefined;

// invariant: a home is written clean when it is absolute and holds no empty, `.` or `..` step and no slash at its end,
// as Go's `filepath.Clean` would leave it.
export function clean(home: string): boolean {
    if (home === '/') {
        return true;
    }
    const steps = home.split('/').slice(1);
    return (
        home.startsWith('/') && steps.every((step) => step !== '' && step !== '.' && step !== '..')
    );
}

// value: the folder of a home the install links the command line in (`scripts/install/link.sh`).
export function linksOf(home: string): string {
    return `${home}/.local/bin`;
}

function placed(variable: Variable, root: string, at: Place): string {
    const home = variable('HOME');
    return home !== undefined && clean(home)
        ? `${home === '/' ? '' : home}/.local/${root}/${at.leaf}`
        : '';
}

// invariant: the home alone places each folder below, and a home not absolute or not written clean places none: the
// state is the leaf under `.local/state`, the data, which holds the machines, the leaf under `.local/share`, and the
// login keychain the file macOS keeps under the home. The preferences are the owner's file under the leaf of `.config`,
// which the program reads and never writes. Each is this program's unless another channel's names are handed.

export function state(variable: Variable, at: Place = here): string {
    return placed(variable, 'state', at);
}

export function data(variable: Variable, at: Place = here): string {
    return placed(variable, 'share', at);
}

export function loginKeychain(variable: Variable): string {
    const home = variable('HOME');
    return home !== undefined && clean(home)
        ? `${home === '/' ? '' : home}/Library/Keychains/login.keychain-db`
        : '';
}

export function preferences(at: Place = here): string {
    return `.config/${at.leaf}/preferences.yaml`;
}
