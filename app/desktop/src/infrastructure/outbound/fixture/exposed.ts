import type {
    Account,
    Awake,
    Network,
    Port,
    Secret,
    Serving,
    Storage,
    StoragePart,
} from '../../../application/fleet/exposed.ts';
import type { Served } from '../../../application/fleet/read.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import type { Mutable } from './state.ts';

const part = (name: string, size: number): StoragePart => ({ name, size });

// value: what a disk holds, as the demo's Storage tab draws it (p-machine.js `mStorage`): a machine's four parts scaled
// value: to its disk, the Mac mini's own with what a free takes, any other device's that answers; free is what the
// value: parts leave of the whole.
export function storageOf(state: Mutable, place: string): Served<Storage> {
    const raw = state.machines[place];
    if (raw === undefined || (raw.kind === 'host' && raw.reach !== 'ok')) {
        return UNSERVED;
    }
    let parts: readonly StoragePart[] = [];
    let rest: StoragePart | undefined = undefined;
    if (raw.kind === 'vm') {
        const scale = raw.disk / 120;
        parts = [
            part('Its system', Math.round(14 * scale)),
            part('Programs', Math.round(22 * scale)),
            part('Its data', Math.round(28 * scale)),
            part('Caches', Math.round(7 * scale)),
        ];
    } else if (place === 'mac-mini') {
        parts = [
            part('Machine disks', state.freed ? 409 : 412),
            part('System images', state.freed ? 58 : 96),
            part('Caches', 58),
            part('Kept by Spwn', 6),
        ];
        rest = part('macOS and the rest', 288);
    } else {
        parts = [part('Machine disks', 60), part('System images', 14)];
        rest = part('macOS and the rest', 601);
    }
    const used = [...parts, ...(rest === undefined ? [] : [rest])].reduce(
        (sum, one) => sum + one.size,
        0,
    );
    return {
        free: raw.disk - used,
        parts,
        ...(rest === undefined ? {} : { rest }),
        total: raw.disk,
    };
}

const port = (number: number, program: string, reach: string, what: string): Port => ({
    port: number,
    program,
    reach,
    what,
});

// value: how a place is reached, as the demo's Network tab draws it (p-machine.js `mNetwork`).
export function networkOf(state: Mutable, place: string): Served<Network> {
    const raw = state.machines[place];
    if (raw === undefined) {
        return UNSERVED;
    }
    let ports = [
        port(22, 'sshd', 'its host only', 'Sign-in'),
        port(5173, 'node', 'the tailnet', 'Dev server'),
    ];
    if (raw.kind === 'host') {
        ports = [
            port(22, 'sshd', 'the tailnet', 'Remote login'),
            port(5000, 'ControlCenter', 'this machine only', 'AirPlay receiver'),
            port(41_641, 'tailscaled', 'the tailnet', 'Tailscale'),
        ];
    } else if (place === 'web-server') {
        ports = [
            port(22, 'sshd', 'the tailnet', 'Sign-in'),
            port(8080, 'caddy', 'the tailnet', 'The preview site'),
        ];
    }
    return { ports, signIn: 'Key only · its key is pinned' };
}

const VAULT = 'Signed in, from the vault';

// value: the sign-ins of a place, as the demo's Accounts tab draws them (p-machine.js `mAccounts`): development-linux
// value: signed out of GitHub until it signs in.
export function accountsOf(state: Mutable, place: string): Served<readonly Account[]> {
    if (state.machines[place] === undefined) {
        return UNSERVED;
    }
    const out = place === 'development-linux' && !state.signed;
    return [
        {
            id: 'github',
            name: 'GitHub',
            said: out ? 'Signed out since yesterday' : VAULT,
            signedIn: !out,
        },
        { id: 'npm', name: 'npm', said: VAULT, signedIn: true },
    ];
}

// value: what a place can read of the vault, as the demo's Passwords tab draws it (p-machine.js `mPasswords`): a bench
// value: the tailnet key alone. Each is a name, a kind and what it is for; the fixture holds no value of any.
export function passwordsOf(state: Mutable, place: string): Served<readonly Secret[]> {
    const raw = state.machines[place];
    if (raw === undefined) {
        return UNSERVED;
    }
    const key: Secret = { kind: 'key', name: 'Tailscale key', purpose: 'to join the tailnet' };
    return raw.mf === 'bench'
        ? [key]
        : [
              { kind: 'token', name: 'GitHub token', purpose: 'for Accounts' },
              { kind: 'token', name: 'npm token', purpose: 'for Accounts' },
              key,
          ];
}

// value: the machines the demo marks as servers (data.js `EXT`, servers).
const SERVERS: ReadonlySet<string> = new Set(['web-server', 'studio-infrastructure']);

// value: a place's serving, as the demo's Servers tab draws it (p-machine.js `mServers`): 99.98 % up over 30 days,
// value: answers in 12 ms, last asked 20 s ago.
export function serversOf(state: Mutable, place: string, now: number): Served<Serving> {
    if (state.machines[place] === undefined) {
        return UNSERVED;
    }
    const server = SERVERS.has(place);
    return {
        answersIn: server ? 12 : UNSERVED,
        checked: now - 20_000,
        health: server ? 'its check answers' : 'no check is set',
        server,
        uptime: server ? 99.98 : UNSERVED,
    };
}

// value: a device's keep-awake, as the demo's widget reads it (p-machine.js `WIDGETS.awake`): the Mac mini until its
// value: hour, or free to sleep once that is stopped; any other device that answers awake; one that is away not read.
export function awakeOf(state: Mutable, place: string): Served<Awake> {
    const raw = state.machines[place];
    if (raw?.kind !== 'host' || raw.reach !== 'ok') {
        return UNSERVED;
    }
    if (place !== 'mac-mini') {
        return { kept: { kind: 'awake' }, power: UNSERVED };
    }
    return {
        kept:
            state.awake === undefined ? { kind: 'may-sleep' } : { at: state.awake, kind: 'until' },
        power: UNSERVED,
    };
}
