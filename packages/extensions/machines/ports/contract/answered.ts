import { wire } from '@spwn/core/extension';

// value: one port a program of the machine listens on that is neither shared nor declared: who reaches it, the widest
// of its addresses, and each address it listens at, `*` for every interface.
export type Listening = {
    readonly program?: string;
    readonly on: readonly string[];
    readonly port: number;
    readonly reach: string;
};

// value: one port shared: who reaches it, the link they reach it at, and the machine that serves it when that is
// another one, the Mac of a guest with no Tailscale of its own.
export type Shared = {
    readonly link: string;
    readonly port: number;
    readonly through?: string;
    readonly to: string;
};

// value: one port declared public, what exposes it, and where it is reached, none when only its route is known: an
// http or https URL said by its scheme, its host, its port and its path, never its query nor its fragment.
export type Declared = { readonly port: number; readonly url?: string; readonly via: string };

// value: an entry of the private network that serves a port Spwn stopped sharing, until the network takes it back, and
// the machine that serves it when that is another one.
export type Owed = {
    readonly port: number;
    readonly served: number;
    readonly through?: string;
    readonly to: string;
};

// value: the ports of a machine: whether its private shares are served over https or plain http; the shares, each
// with its audience and its link; the ports declared public by something outside Spwn; each entry of the private
// network the network did not take back yet, which Spwn asks it to remove again at every beat; and every other port
// a program listens on, by who reaches it, which `ports.list` alone reads and every other call answers empty; and
// `at`, which `ports.list` alone says, when that reading began, by the engine's clock.
export type Ports = {
    readonly declared: readonly Declared[];
    readonly https: boolean;
    readonly listening: readonly Listening[];
    readonly machine: string;
    readonly owed: readonly Owed[];
    readonly shares: readonly Shared[];
    readonly at?: string;
};

const sharedDocument = wire.document('', {
    port: wire.integer(),
    to: wire.text(),
    link: wire.text(),
    through: wire.sometimes(wire.text()),
});

const declaredDocument = wire.document('', {
    port: wire.integer(),
    via: wire.text(),
    url: wire.sometimes(wire.text()),
});

const owedDocument = wire.document('', {
    port: wire.integer(),
    served: wire.integer(),
    to: wire.text(),
    through: wire.sometimes(wire.text()),
});

const addresses = wire.list(wire.text());

const listeningDocument = wire.document('', {
    port: wire.integer(),
    reach: wire.text(),
    on: addresses,
    program: wire.sometimes(wire.text()),
});

export const portsDocument = wire.document('', {
    machine: wire.text(),
    https: wire.bool(),
    shares: wire.list(sharedDocument),
    declared: wire.list(declaredDocument),
    owed: wire.list(owedDocument),
    listening: wire.list(listeningDocument),
    at: wire.sometimes(wire.text()),
});
