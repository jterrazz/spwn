import { compare, quote, said, unproven } from '../../program.ts';
import type { Answer, Model, Process, Respond, State } from '../../program.ts';
import { readdressed, redrawn, sha } from './config.ts';

// value: where `tart` keeps its machines under the folder its own variable names, one folder per machine.

const root = '.tart/vms/';
const config = 'config.json';
const version = '2.42.0';
const usage = "Usage: tart <subcommand>\n  See 'tart --help' for more information.\n";

// value: the moment the fake says a machine was last read, one the real disk could hold, since it reads no clock.

const accessed = '2026-01-01T00:00:00Z';

function folderOf(state: State, name: string): string {
    return `${state.home}/${root}${name}/`;
}

function held(state: State, name: string): boolean {
    return state.held.includes(`${folderOf(state, name)}${config}`);
}

// value: the machines of the state by name, each the files of its folder; a folder with no configuration is none a
// case laid, so the whole state is then unknown.

function machines(state: State): Map<string, Record<string, string>> | undefined {
    const found = new Map<string, Record<string, string>>();
    const prefix = `${state.home}/${root}`;
    for (const [path, content] of Object.entries(state.files).filter(([file]) =>
        file.startsWith(prefix),
    )) {
        const [machine = '', ...rest] = path.slice(prefix.length).split('/');
        if (rest.length === 0) {
            return undefined;
        }
        found.set(machine, { ...found.get(machine), [rest.join('/')]: content });
    }
    return [...found.values()].every((files) => config in files) ? found : undefined;
}

function names(found: ReadonlyMap<string, unknown>): string[] {
    return [...found.keys()].toSorted(compare);
}

function local(...named: string[]): boolean {
    return !named.some((each) => /[/:@]/u.test(each));
}

function missing(name: string): Answer {
    return said({ exit: 2, stderr: `the specified VM ${quote(name)} does not exist\n` });
}

function notRunning(name: string): Answer {
    return said({ exit: 2, stderr: `VM ${quote(name)} is not running\n` });
}

function moved(
    state: State,
    from: string,
    to: string | undefined,
    files: Readonly<Record<string, string>>,
): State {
    const next = state.clone();
    const gone = new Set(Object.keys(files).map((file) => `${folderOf(state, from)}${file}`));
    next.files = Object.fromEntries(Object.entries(next.files).filter(([path]) => !gone.has(path)));
    for (const [file, content] of Object.entries(to === undefined ? {} : files)) {
        next.files[`${folderOf(state, to ?? from)}${file}`] = content;
    }
    return next;
}

// invariant: a process holds the lock of a machine's configuration until the case ends, as `tart run` does: the
// machine named by `MACHINE` is then running; one not there, or held already, is no state a case started from.

const hold: Process = (state, env) => {
    const name = env.MACHINE ?? '';
    if (machines(state)?.has(name) !== true || Object.keys(env).length !== 1 || held(state, name)) {
        return [state, false];
    }
    const next = state.clone();
    next.held.push(`${folderOf(state, name)}${config}`);
    return [next, true];
};

function object(state: State, name: string): string {
    const on = held(state, name);
    const members = [
        `"Accessed" : ${quote(accessed)}`,
        '"Disk" : 0',
        `"Name" : ${quote(name)}`,
        `"Running" : ${on}`,
        '"Size" : 0',
        '"Source" : "local"',
        `"State" : ${quote(on ? 'running' : 'stopped')}`,
    ];
    return `  {\n${members.map((member) => `    ${member}`).join(',\n')}\n  }`;
}

// invariant: `tart list --format json` writes each machine as seven members, in the order of the names; a machine
// whose disk or firmware holds anything is no ground a case laid.

const listed: Respond = (state) => {
    const found = machines(state);
    const full = [...(found?.values() ?? [])].some(
        (files) => (files['disk.img'] ?? '') !== '' || (files['nvram.bin'] ?? '') !== '',
    );
    if (found === undefined || full) {
        return [unproven, state];
    }
    const objects = names(found).map((name) => object(state, name));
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

// value: the pair of a clone or a rename, once the machines are read: unproven when they cannot be, when a name is an
// image of a registry, when both names are one, or when the source is missing and the target taken.

function pair(
    state: State,
    words: Readonly<Record<string, string>>,
): undefined | { found: Map<string, Record<string, string>>; from: string; to: string } {
    const from = words.from ?? '';
    const to = words.to ?? '';
    const found = machines(state);
    if (
        found === undefined ||
        !local(from, to) ||
        from === to ||
        (!found.has(from) && found.has(to))
    ) {
        return undefined;
    }
    return { found, from, to };
}

// invariant: a clone is its source's folder under the new name, its address and identifier drawn from the new name, so
// two runs agree and no two machines share an address.

const clone: Respond = (state, words) => {
    const named = pair(state, words);
    const source = named?.found.get(named.from);
    if (named === undefined || source === undefined) {
        return [named === undefined ? unproven : missing(named.from), state];
    }
    if (named.found.has(named.to)) {
        return [
            said({
                exit: 64,
                stderr: `Error: VM ${quote(named.to)} already exists, use --overwrite to replace it\n${usage}`,
            }),
            state,
        ];
    }
    const drawn = redrawn(source[config] ?? '', named.to);
    if (drawn === undefined) {
        return [unproven, state];
    }
    return [said({}), moved(state, named.to, named.to, { ...source, [config]: drawn })];
};

const rename: Respond = (state, words) => {
    const named = pair(state, words);
    const source = named?.found.get(named.from);
    if (named === undefined || source === undefined) {
        return [
            named === undefined
                ? unproven
                : said({
                      exit: 64,
                      stderr: `Error: failed to rename a non-existent local VM: ${named.from}\n${usage}`,
                  }),
            state,
        ];
    }
    const taken = named.found.has(named.to);
    if (held(state, named.from)) {
        return [
            taken ? unproven : said({ exit: 1, stderr: `VM ${quote(named.from)} is running\n` }),
            state,
        ];
    }
    if (taken) {
        return [
            said({
                exit: 64,
                stderr: `Error: failed to rename VM ${named.from}, target VM ${named.to} already exists, delete it first!\n${usage}`,
            }),
            state,
        ];
    }
    return [said({}), moved(state, named.from, named.to, source)];
};

// value: a machine a run names, once the machines are read and the name is local: unproven when they cannot be, the
// refusal of a machine not there, or its files.

function there(state: State, name: string): Answer | Record<string, string> {
    const found = machines(state);
    if (found === undefined || !local(name)) {
        return unproven;
    }
    return found.get(name) ?? missing(name);
}

function refused(found: Answer | Record<string, string>): found is Answer {
    return 'exit' in found && 'unproven' in found && typeof found.exit === 'number';
}

const remove: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if (refused(found)) {
        return [found, state];
    }
    return held(state, name)
        ? [said({ exit: 1, stderr: `VM ${quote(name)} is running\n` }), state]
        : [said({}), moved(state, name, undefined, found)];
};

// invariant: `tart set <name> --random-mac` gives a stopped machine an address drawn anew and prints nothing (tart
// 2.42.0, `Sources/tart/Commands/Set.swift:8-9,26-27,89-99`); a machine not there, or held, is no case.

const readdress: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    const drawn =
        refused(found) || held(state, name) ? undefined : readdressed(found[config] ?? '');
    if (drawn === undefined) {
        return [unproven, state];
    }
    const next = state.clone();
    next.files[`${folderOf(state, name)}${config}`] = drawn;
    return [said({}), next];
};

// invariant: `tart run` of a machine that is there boots it, which no case has done; only a machine not there is said.

const run: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if (!refused(found) || found.unproven) {
        return [unproven, state];
    }
    return [
        said({ exit: 1, stderr: `Error: the specified VM ${quote(name)} does not exist\n` }),
        state,
    ];
};

const arp = ' (not all Linux distributions are compatible with the ARP resolver)';

function address(resolver: string): Respond {
    return (state, words) => {
        const name = words.name ?? '';
        const found = there(state, name);
        if (refused(found)) {
            return [found, state];
        }
        const found1 = held(state, name)
            ? 'no IP address found'
            : 'no IP address found, is your VM running?';
        return [said({ exit: 1, stderr: `${found1}${resolver}\n` }), state];
    };
}

function stop(timed: boolean): Respond {
    return (state, words) => {
        const name = words.name ?? '';
        const found = there(state, name);
        const on = held(state, name);
        if ((refused(found) && found.unproven) || (on && !timed)) {
            return [unproven, state];
        }
        if (refused(found) || !on) {
            return [refused(found) ? found : notRunning(name), state];
        }
        const next = state.clone();
        next.held = next.held.filter((path) => path !== `${folderOf(state, name)}${config}`);
        return [said({}), next];
    };
}

const agentless =
    'Failed to connect to the VM using its control socket: The operation couldn’t be completed. (GRPC.GRPCConnectionPoolError error 1.), is the Tart Guest Agent running?\n';

const execute: Respond = (state, words) => {
    const name = words.name ?? '';
    const found = there(state, name);
    if (refused(found)) {
        return [found, state];
    }
    return [held(state, name) ? said({ exit: 1, stderr: agentless }) : notRunning(name), state];
};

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

// value: `tart`, as far as a case has said: machines listed, cloned, renamed, deleted and stopped, and what it says to
// one stopped, held by `serve: [- held: { MACHINE: <name> }]`, or not there; booting one is unproven.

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
