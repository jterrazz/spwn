import { compare, said, targetString, uint16, unproven, without } from '../../program.ts';
import type { Model, Process, Respond } from '../../program.ts';

// value: the ports the tailnet lets a node funnel on, and no other.

const funnels = new Set([443, 8443, 10_000]);

// invariant: a node is signed in to the tailnet its `NAME` says, the name it is reached at there, and nothing else is
// given; a node signed in already is no state a case starts from.

const signIn: Process = (state, env) => {
    const name = env.NAME ?? '';
    if (Object.keys(env).length !== 1 || name === '' || state.node !== '') {
        return [state, false];
    }
    const next = state.clone();
    next.node = name;
    return [next, true];
};

const status: Respond = (state) => {
    if (state.node === '') {
        return [said({ exit: 1, stdout: 'Logged out.\n' }), state];
    }
    return [
        said({ stdout: `100.64.0.1  ${state.node.split('.')[0] ?? ''}  admin@  linux  -\n` }),
        state,
    ];
};

// value: an object of JSON as Go's `json.MarshalIndent(value, "", "  ")` writes one: its members in the order given,
// which is the order of the struct's fields or, for a map, of its keys as text; an empty one as `{}`.

type Json = boolean | readonly (readonly [string, Json])[] | string;

function indented(value: Json, depth: number): string {
    if (typeof value !== 'object') {
        return JSON.stringify(value);
    }
    if (value.length === 0) {
        return '{}';
    }
    const pad = '  '.repeat(depth + 1);
    const members = value.map(
        ([key, member]) => `${pad}${JSON.stringify(key)}: ${indented(member, depth + 1)}`,
    );
    return `{\n${members.join(',\n')}\n${'  '.repeat(depth)}}`;
}

// invariant: what the tailnet is served, read alike by `serve status` and `funnel status`: nothing is an empty object;
// each port served is its listener, its handler at the root, and, for one the internet reaches, its funnel. A tailnet
// served something on a node signed in to none is no state a case laid.

const served: Respond = (state) => {
    const ports = Object.keys(state.shares).toSorted(compare);
    if (ports.length === 0) {
        return [said({ stdout: '{}\n' }), state];
    }
    if (state.node === '') {
        return [unproven, state];
    }
    const at = (port: string): string => `${state.node}:${port}`;
    const tcp = ports.map((port): readonly [string, Json] => {
        const plain = state.shares[port]?.plain === true;
        return [port, [plain ? ['HTTP', true] : ['HTTPS', true]]];
    });
    const web = ports
        .map((port): readonly [string, Json] => [
            at(port),
            [
                [
                    'Handlers',
                    [['/', [['Proxy', targetString({ port: state.shares[port]?.port ?? 0 })]]]],
                ],
            ],
        ])
        .toSorted((a, b) => compare(a[0], b[0]));
    const funnel = ports
        .filter((port) => state.shares[port]?.funnel === true)
        .map((port): readonly [string, Json] => [at(port), true])
        .toSorted((a, b) => compare(a[0], b[0]));
    const config: [string, Json][] = [
        ['TCP', tcp],
        ['Web', web],
    ];
    if (funnel.length > 0) {
        config.push(['AllowFunnel', funnel]);
    }
    return [said({ stdout: `${indented(config, 0)}\n` }), state];
};

function loopbackOf(word: string): number | undefined {
    const prefix = 'http://127.0.0.1:';
    return word.startsWith(prefix) ? portOf(word.slice(prefix.length)) : undefined;
}

function portOf(word: string): number | undefined {
    const port = uint16(word);
    return port === undefined || port === 0 ? undefined : port;
}

// invariant: a node signed in serves a target of its own loopback on a port nothing serves yet, to the internet only
// on a port the tailnet funnels on, over https or, to the tailnet alone, plain http, and prints the link it is reached
// at; a port served already, a target that is not its loopback, and a node signed in to nothing are no runs a case has
// said.

function set(funnel: boolean, plain: boolean): Respond {
    return (state, words) => {
        const port = portOf(words.port ?? '');
        const target = loopbackOf(words.target ?? '');
        if (
            state.node === '' ||
            port === undefined ||
            target === undefined ||
            String(port) in state.shares ||
            (funnel && !funnels.has(port))
        ) {
            return [unproven, state];
        }
        const next = state.clone();
        next.shares[String(port)] = { funnel, plain, port: target };
        const [reach, verb] = funnel
            ? ['on the internet', 'Funnel']
            : ['within your tailnet', 'Serve'];
        const [scheme, standard] = plain ? ['http', 80] : ['https', 443];
        const link =
            port === standard ? `${scheme}://${state.node}/` : `${scheme}://${state.node}:${port}/`;
        return [
            said({
                stdout: `Available ${reach}:\n\n${link}\n|-- proxy ${targetString({ port: target })}\n\n${verb} started and running in the background.\nTo disable the proxy, run: tailscale ${verb.toLowerCase()} --${scheme}=${port} off\n`,
            }),
            next,
        ];
    };
}

// invariant: a port served is taken back by the verb and the scheme it was served by, and prints nothing; a port
// served by the other verb or scheme, or not served, is no run a case has said.

function off(funnel: boolean, plain: boolean): Respond {
    return (state, words) => {
        const port = portOf(words.port ?? '');
        const target = port === undefined ? undefined : state.shares[String(port)];
        if (
            state.node === '' ||
            target === undefined ||
            target.funnel !== funnel ||
            target.plain !== plain
        ) {
            return [unproven, state];
        }
        const next = state.clone();
        next.shares = without(next.shares, String(port));
        return [said({}), next];
    };
}

function observe(state: Parameters<Respond>[0]): string[] {
    return Object.keys(state.shares)
        .map(Number)
        .toSorted((a, b) => a - b)
        .map((port) => {
            const target = state.shares[String(port)];
            return `${port} ${targetString({ port: target?.port ?? 0 })}${target?.funnel === true ? ' funnel' : ''}${target?.plain === true ? ' http' : ''}`;
        });
}

// value: `tailscale status`, `serve status` and `funnel status`, the reads a share of a port starts from, and the six
// runs that set a share and take it back, each to the tailnet alone (`serve`), over https or plain http, or to the
// internet too (`funnel`), over https alone, as far as a case has said what they answer. A node signed in to no
// tailnet says it is logged out, exiting 1, and a tailnet served nothing is an empty JSON object: a real run attested
// both. A node signed in, which a case starts by `signed-in`, and what it answers once signed in, are a HYPOTHESIS of
// 2026-11-30 written from Tailscale's own words: no proof signs in to a tailnet, so no real run can attest them. What
// it reads of a machine is each port served, its target, and whether the internet reaches it.

export function model(): Model {
    return {
        claims: [
            { answer: status, shape: 'status' },
            { answer: served, shape: 'serve status --json' },
            { answer: served, shape: 'funnel status --json' },
            { answer: set(false, false), shape: 'serve --bg --https <port> <target>' },
            { answer: set(false, true), shape: 'serve --bg --http <port> <target>' },
            { answer: set(true, false), shape: 'funnel --bg --https <port> <target>' },
            { answer: off(false, false), shape: 'serve --https <port> off' },
            { answer: off(false, true), shape: 'serve --http <port> off' },
            { answer: off(true, false), shape: 'funnel --https <port> off' },
        ],
        observe,
        program: 'tailscale',
        serves: { 'signed-in': signIn },
    };
}
