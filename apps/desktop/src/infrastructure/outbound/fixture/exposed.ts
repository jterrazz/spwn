import type {
    Account,
    Awake,
    Network,
    Port,
    Secret,
    Serving,
    Storage,
} from '../../../application/fleet/exposed.ts';
import type { Served } from '../../../application/fleet/read.ts';
import { UNSERVED } from '../../../application/fleet/read.ts';
import type { Raw } from './shapes.ts';
import type { Mutable } from './state.ts';

// value: the disk the Mac mini keeps its own files and its system images on.
export const VOLUME = 'internal';

// value: the free disk of a place that answers, as every page of the demo says it.
export function diskFree(state: Mutable, place: string, raw: Raw): number {
    if (raw.kind === 'vm') {
        return Math.round(raw.disk * 0.41);
    }
    if (place !== 'mac-mini') {
        return 325;
    }
    return state.freed ? 181 : 140;
}

// value: what a disk holds, as storage.show answers it: the caches a machine can rebuild, and all the rest in one share;
// value: the Mac mini's own once its freed image and leftover disk are gone, any other device's that answers.
export function storageOf(state: Mutable, place: string): Served<Storage> {
    const raw = state.machines[place];
    if (raw === undefined || (raw.kind === 'host' && raw.reach !== 'ok')) {
        return UNSERVED;
    }
    const mini = place === 'mac-mini';
    const caches = mini ? 58 : raw.kind === 'vm' ? Math.round((7 * raw.disk) / 120) : 0;
    const free = diskFree(state, place, raw);
    const rest = raw.disk - free - caches;
    return {
        free,
        parts: caches > 0 ? [{ name: 'Caches', size: caches }] : [],
        rest: { name: caches > 0 ? 'Everything else' : 'Used', size: rest },
        total: raw.disk,
        ...(mini ? { volume: VOLUME } : {}),
    };
}

const port = (number: number, program: string, reach: string): Port => ({
    port: number,
    program,
    reach,
    what: UNSERVED,
});

// value: how a place is reached, as the demo's Network tab draws it (p-machine.js `mNetwork`).
export function networkOf(state: Mutable, place: string): Served<Network> {
    const raw = state.machines[place];
    if (raw === undefined) {
        return UNSERVED;
    }
    let ports = [port(22, 'sshd', 'its host only'), port(5173, 'node', 'the tailnet')];
    if (raw.kind === 'host') {
        ports = [
            port(22, 'sshd', 'the tailnet'),
            port(5000, 'ControlCenter', 'this machine only'),
            port(41_641, 'tailscaled', 'the tailnet'),
        ];
    } else if (place === 'web-server') {
        ports = [port(22, 'sshd', 'the tailnet'), port(8080, 'caddy', 'the tailnet')];
    }
    return { ports, signIn: UNSERVED };
}

const VAULT = 'Signed in, from the vault';

// value: the sign-ins of a place, as the demo's Accounts tab draws them (p-machine.js `mAccounts`): domekitchen-linux
// value: signed out of GitHub until it signs in.
export function accountsOf(state: Mutable, place: string): Served<readonly Account[]> {
    if (state.machines[place] === undefined) {
        return UNSERVED;
    }
    if (state.machines[place].mf === 'bench') {
        return [];
    }
    const out = place === 'domekitchen-linux' && !state.signed;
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
// value: the tailnet key alone. Each is a name and a kind; the vault keeps no purpose, and the fixture no value.
export function passwordsOf(state: Mutable, place: string): Served<readonly Secret[]> {
    const raw = state.machines[place];
    if (raw === undefined) {
        return UNSERVED;
    }
    const key: Secret = { kind: 'key', name: 'Tailscale key', purpose: UNSERVED };
    return raw.mf === 'bench'
        ? [key]
        : [
              { kind: 'token', name: 'GitHub token', purpose: UNSERVED },
              { kind: 'token', name: 'npm token', purpose: UNSERVED },
              key,
          ];
}

// value: a place's serving, last asked 20 s ago.
export function serversOf(state: Mutable, place: string, now: number): Served<Serving> {
    if (state.machines[place] === undefined) {
        return UNSERVED;
    }
    const server = state.servers.has(place);
    return {
        checked: now - 20_000,
        health: server ? 'its check answers' : 'no check is set',
        keeps: server
            ? { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' }
            : UNSERVED,
        server,
        tone: server ? 'ok' : 'off',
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
