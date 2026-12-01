import { createHash } from 'node:crypto';

import { compare, quote, said, unproven } from '../../program.ts';
import type { Answer, Model, Process, Respond, State } from '../../program.ts';

// value: where `tart` keeps its machines: the folder its own variable names, which a case points under the home, one
// folder per machine holding its configuration, its disk and its firmware store.
export const home = '.tart';
const root = `${home}/vms/`;
const config = 'config.json';

// value: where a guest of that name is laid under the home, by the file that makes it a machine of `tart`: the folder
// a case's TART_HOME names stands for any folder a TART_HOME names.
export function laid(name: string): string {
    return `${root}${name}/${config}`;
}

// value: the release whose answers the cases are, as `tart --version` prints it.
const version = '2.42.0';

// value: what `tart` adds under an error its parser raised, word for word.
const usage = "Usage: tart <subcommand>\n  See 'tart --help' for more information.\n";

// value: the moment the fake says a machine was last read: one the real disk could hold, since the fake reads no clock.
const accessed = '2026-01-01T00:00:00Z';

// value: the lock `tart run` holds while its machine runs: the one of its configuration.
function lock(state: State, name: string): string {
    return `${state.home}/${root}${name}/${config}`;
}

function held(state: State, name: string): boolean {
    return state.held.includes(lock(state, name));
}

// value: the machines of the state by name, each the files of its folder by their name there. A folder with no
// configuration is no machine a case has laid, so the whole state is then unknown.
function machines(state: State): Map<string, Record<string, string>> | undefined {
    const found = new Map<string, Record<string, string>>();
    const prefix = `${state.home}/${root}`;
    for (const [path, content] of Object.entries(state.files)) {
        if (!path.startsWith(prefix)) {
            continue;
        }
        const inside = path.slice(prefix.length);
        const slash = inside.indexOf('/');
        if (slash === -1) {
            return undefined;
        }
        const files = found.get(inside.slice(0, slash)) ?? {};
        files[inside.slice(slash + 1)] = content;
        found.set(inside.slice(0, slash), files);
    }
    return [...found.values()].every((files) => config in files) ? found : undefined;
}

function names(found: ReadonlyMap<string, unknown>): string[] {
    return [...found.keys()].toSorted(compare);
}

// value: a name a case has said `tart` answers for: a local machine's, never an image of a registry.
function local(...named: string[]): boolean {
    return !named.some((each) => /[/:@]/u.test(each));
}

function missing(name: string): Answer {
    return said({ exit: 2, stderr: `the specified VM ${quote(name)} does not exist\n` });
}

function running(name: string): Answer {
    return said({ exit: 1, stderr: `VM ${quote(name)} is running\n` });
}

function notRunning(name: string): Answer {
    return said({ exit: 2, stderr: `VM ${quote(name)} is not running\n` });
}

// value: a process that holds the lock of a machine's configuration until the case ends, as `tart run` does while its
// machine runs: the machine named by `MACHINE` is then running. A machine that is not there, or already held, is no
// state a case has started from.
const hold: Process = (state, env) => {
    const name = env.MACHINE ?? '';
    const found = machines(state);
    if (found?.has(name) !== true || Object.keys(env).length !== 1 || held(state, name)) {
        return [state, false];
    }
    const next = state.clone();
    next.held.push(lock(state, name));
    return [next, true];
};

// invariant: `tart list --format json` writes each machine as an object of seven members, in the order of the names,
// the members in an order it draws each run, which the claim's keyed reads away. A disk and a size of zero are what it
// says of the empty disk and firmware a ground lays; a machine whose files hold more is no ground a case laid.
const listed: Respond = (state) => {
    const found = machines(state);
    if (
        found === undefined ||
        [...found.values()].some(
            (files) => (files['disk.img'] ?? '') !== '' || (files['nvram.bin'] ?? '') !== '',
        )
    ) {
        return [unproven, state];
    }
    const objects = names(found).map((name) => {
        const on = held(state, name);
        return `  {\n    "Accessed" : ${quote(accessed)},\n    "Disk" : 0,\n    "Name" : ${quote(name)},\n    "Running" : ${on},\n    "Size" : 0,\n    "Source" : "local",\n    "State" : ${quote(on ? 'running' : 'stopped')}\n  }`;
    });
    return [
        said({ stdout: objects.length === 0 ? '[\n\n]\n' : `[\n${objects.join(',\n')}\n]\n` }),
        state,
    ];
};

const list: Respond = (state) => {
    const found = machines(state);
    return [
        found === undefined
            ? unproven
            : said({
                  stdout: names(found)
                      .map((name) => `${name}\n`)
                      .join(''),
              }),
        state,
    ];
};

function hex(bytes: Uint8Array, count: number): string {
    return [...bytes.subarray(0, count)]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join(':');
}

function sha(text: string | Uint8Array): Buffer {
    return createHash('sha256').update(text).digest();
}

// value: the frame of a machine identifier as `tart` writes it, a property list holding one UUID, and where the UUID
// sits in it.
const frame = Buffer.concat([
    Buffer.from('bplist00', 'latin1'),
    Buffer.from([0xd1, 0x01, 0x02]),
    Buffer.from('TUUIDO', 'latin1'),
    Buffer.from([0x10, 0x10]),
]);

function cut(line: string): readonly [string, string, boolean] {
    const at = line.indexOf(' : ');
    return at === -1 ? [line, '', false] : [line.slice(0, at), line.slice(at + 3), true];
}

function base64(value: string): Buffer | undefined {
    return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(value)
        ? Buffer.from(value, 'base64')
        : undefined;
}

// value: the configuration of a clone: the source's, line for line, with its network address and its identifier drawn
// from the name of the clone, a locally administered address and a UUID of version 4. A configuration without either
// line is none a case laid.
function redrawn(source: string, name: string): string | undefined {
    const sum = sha(name);
    const mac = Buffer.from(sum.subarray(0, 6));
    mac[0] = ((mac[0] ?? 0) & 0xfe) | 0x02;
    const id = Buffer.from(sum.subarray(6, 22));
    id[6] = ((id[6] ?? 0) & 0x0f) | 0x40;
    id[8] = ((id[8] ?? 0) & 0x3f) | 0x80;
    let drawn = 0;
    const lines = source.split('\n').map((line): string | undefined => {
        const [key, value, found] = cut(line);
        if (key.trim() === '"macAddress"') {
            drawn += 1;
            return `${key} : "${hex(mac, 6)}",`;
        }
        if (key.trim() !== '"machineIdentifier"') {
            return line;
        }
        const raw = base64(value.replaceAll(/^[",]+|[",]+$/gu, ''));
        if (
            !found ||
            raw === undefined ||
            raw.length < frame.length + 16 ||
            !raw.subarray(0, frame.length).equals(frame)
        ) {
            return undefined;
        }
        id.copy(raw, frame.length);
        drawn += 1;
        return `${key} : "${raw.toString('base64')}",`;
    });
    return drawn === 2 && !lines.includes(undefined) ? lines.join('\n') : undefined;
}

function refusedPair(
    found: Map<string, Record<string, string>> | undefined,
    from: string,
    to: string,
): boolean {
    return (
        found === undefined ||
        !local(from, to) ||
        from === to ||
        (!found.has(from) && found.has(to))
    );
}

// invariant: a clone is its source's folder under the new name, with the network address and the identifier of the
// machine drawn anew, as the real clone draws them; the fake draws them from the new name, so two runs agree and no two
// machines share an address.
const clone: Respond = (state, words) => {
    const from = words.from ?? '';
    const to = words.to ?? '';
    const found = machines(state);
    if (refusedPair(found, from, to) || found === undefined) {
        return [unproven, state];
    }
    const source = found.get(from);
    if (source === undefined) {
        return [missing(from), state];
    }
    if (found.has(to)) {
        return [
            said({
                exit: 64,
                stderr: `Error: VM ${quote(to)} already exists, use --overwrite to replace it\n${usage}`,
            }),
            state,
        ];
    }
    const drawn = redrawn(source[config] ?? '', to);
    if (drawn === undefined) {
        return [unproven, state];
    }
    const next = state.clone();
    for (const [file, content] of Object.entries(source)) {
        next.files[`${state.home}/${root}${to}/${file}`] = content;
    }
    next.files[`${state.home}/${root}${to}/${config}`] = drawn;
    return [said({}), next];
};

const rename: Respond = (state, words) => {
    const from = words.from ?? '';
    const to = words.to ?? '';
    const found = machines(state);
    if (refusedPair(found, from, to) || found === undefined) {
        return [unproven, state];
    }
    const source = found.get(from);
    if (source === undefined) {
        return [
            said({
                exit: 64,
                stderr: `Error: failed to rename a non-existent local VM: ${from}\n${usage}`,
            }),
            state,
        ];
    }
    if (held(state, from)) {
        return [found.has(to) ? unproven : running(from), state];
    }
    if (found.has(to)) {
        return [
            said({
                exit: 64,
                stderr: `Error: failed to rename VM ${from}, target VM ${to} already exists, delete it first!\n${usage}`,
            }),
            state,
        ];
    }
    const next = state.clone();
    for (const [file, content] of Object.entries(source)) {
        delete next.files[`${state.home}/${root}${from}/${file}`];
        next.files[`${state.home}/${root}${to}/${file}`] = content;
    }
    return [said({}), next];
};

// value: what a run on one machine answers once the machines are read and the name is local and there: unproven when
// they cannot be read or the name is an image of a registry, and the refusal of a machine that is not there.
function there(
    state: State,
    name: string,
): { readonly answer: Answer } | { readonly files: Record<string, string> } {
    const found = machines(state);
    if (found === undefined || !local(name)) {
        return { answer: unproven };
    }
    const files = found.get(name);
    return files === undefined ? { answer: missing(name) } : { files };
}

const remove: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if ('answer' in found) {
        return [found.answer, state];
    }
    if (held(state, name)) {
        return [running(name), state];
    }
    const next = state.clone();
    for (const file of Object.keys(found.files)) {
        delete next.files[`${state.home}/${root}${name}/${file}`];
    }
    return [said({}), next];
};

// invariant: `tart set <name> --random-mac` gives a stopped machine a network address drawn anew and prints nothing:
// tart 2.42.0 takes the name as its one argument and the flag after it (`Sources/tart/Commands/Set.swift:8-9,26-27`),
// draws `VZMACAddress.randomLocallyAdministered()` and saves the configuration (`:89-99`). The fake draws it from the
// address before, so two runs agree and it is never the one a clone drew. A machine not there, or held, is no case.
const readdress: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if ('answer' in found || held(state, name)) {
        return [unproven, state];
    }
    let drawn = false;
    const lines = (found.files[config] ?? '').split('\n').map((line) => {
        const [key, value, cutted] = cut(line);
        if (!cutted || key.trim() !== '"macAddress"') {
            return line;
        }
        const sum = sha(value);
        sum[0] = ((sum[0] ?? 0) & 0xfe) | 0x02;
        drawn = true;
        return `${key} : "${hex(sum, 6)}",`;
    });
    if (!drawn) {
        return [unproven, state];
    }
    const next = state.clone();
    next.files[`${state.home}/${root}${name}/${config}`] = lines.join('\n');
    return [said({}), next];
};

// invariant: `tart run` of a machine that is there boots it and holds it as long as it runs; no case has booted one,
// so only the refusal of a machine that is not there is answered.
const run: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if (!('answer' in found) || found.answer.unproven) {
        return [unproven, state];
    }
    return [
        said({ exit: 1, stderr: `Error: the specified VM ${quote(name)} does not exist\n` }),
        state,
    ];
};

// value: the resolver that reads the address from the host's neighbour table, which `tart` says some guests do not
// answer.
const arp = ' (not all Linux distributions are compatible with the ARP resolver)';

// value: what `tart ip` answers, whichever wait it is given: no address, for a machine stopped and for one held with
// no guest behind it to lease one, each said its own way.
function address(resolver: string): Respond {
    return (state, words) => {
        const name = words.name ?? '';
        const found = there(state, name);
        if ('answer' in found) {
            return [found.answer, state];
        }
        const said1 = held(state, name)
            ? 'no IP address found'
            : 'no IP address found, is your VM running?';
        return [said({ exit: 1, stderr: `${said1}${resolver}\n` }), state];
    };
}

// value: what `tart stop` answers: a stopped machine is refused; a held one is stopped, its process ended and the lock
// let go, as far as a case has said, with a timeout given.
function stop(timed: boolean): Respond {
    return (state, words) => {
        const name = words.name ?? '';
        const found = there(state, name);
        if ('answer' in found && found.answer.unproven) {
            return [unproven, state];
        }
        if (held(state, name) && !timed) {
            return [unproven, state];
        }
        if ('answer' in found) {
            return [found.answer, state];
        }
        if (!held(state, name)) {
            return [notRunning(name), state];
        }
        const next = state.clone();
        next.held = next.held.filter((path) => path !== lock(state, name));
        return [said({}), next];
    };
}

// value: what `tart exec` answers: a stopped machine is refused, and a held one has no guest agent to reach.
const execute: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if ('answer' in found) {
        return [found.answer, state];
    }
    if (held(state, name)) {
        return [
            said({
                exit: 1,
                stderr: 'Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?\n',
            }),
            state,
        ];
    }
    return [notRunning(name), state];
};

// value: the machines `tart` holds, by name, each with the bytes of its configuration: what a list reads, and what an
// undo is held to.
function observe(state: State): string[] {
    const found = machines(state);
    if (found === undefined) {
        return ['a folder of machines no case laid'];
    }
    return names(found).map(
        (name) =>
            `${name} config sha256:${sha(found.get(name)?.[config] ?? '').toString('hex')} running:${held(state, name)}`,
    );
}

// value: `tart`, as far as a case has said what it answers: machines listed, cloned, renamed and deleted, and what it
// says to a machine that is stopped, held or not there. A machine is running while a process holds the lock of its
// configuration, which is what `tart run` does; a case starts that process with `serve: [- held: { MACHINE: <name> }]`,
// so no machine is booted. A held machine has no guest behind it: it answers no address and no command. Booting a
// machine that is there, and a machine named as an image of a registry, are unproven.
export function model(): Model {
    return {
        claims: [
            { answer: (state) => [said({ stdout: `${version}\n` }), state], shape: '--version' },
            { answer: list, shape: 'list --quiet' },
            { answer: listed, keyed: true, shape: 'list --format json' },
            { answer: clone, shape: 'clone <from> <to>' },
            { answer: rename, shape: 'rename <from> <to>' },
            { answer: remove, shape: 'delete <name>' },
            { answer: readdress, shape: 'set <name> --random-mac' },
            { answer: run, shape: 'run --no-graphics <name>' },
            { answer: run, shape: 'run --no-graphics --net-bridged <interface> <name>' },
            { answer: address(''), shape: 'ip <name>' },
            { answer: address(''), shape: 'ip <name> --wait <seconds>' },
            { answer: address(arp), shape: 'ip <name> --resolver arp' },
            { answer: address(arp), shape: 'ip <name> --wait <seconds> --resolver arp' },
            { answer: stop(false), shape: 'stop <name>' },
            { answer: stop(true), shape: 'stop --timeout <seconds> <name>' },
            { answer: execute, shape: 'exec <name> <command>' },
        ],
        env: ['TART_HOME=$WORKDIR/.tart'],
        observe,
        program: 'tart',
        serves: { held: hold },
    };
}
