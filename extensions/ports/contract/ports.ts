import { refused as declined, failed, Mode, wire } from '@spwn/core/extension';

// value: who may reach a port of a machine, from the narrowest: the machine itself, the private network its owner's
// machines share, or anyone on the internet. Go names them `Local`, `Private` and `Public`; the two last are words
// JavaScript keeps, so the three are named as the fields of one value.
export const audience = { local: 'local', private: 'private', public: 'public' } as const;

// value: the audiences, from the narrowest, as `--to` takes them.
export const audiences: readonly string[] = [audience.local, audience.private, audience.public];

// value: the audience of a share that names none, the private network, as the words of `ports share` say.
export const unnamed = audience.private;

// value: what exposes a port a machine declares public, from outside Spwn, as `--via` takes it.
export const routes: readonly string[] = ['cloudflare-tunnel', 'tailscale-funnel', 'lan'];

// value: the words `ports https` takes: https with a certificate, or plain http.
export const schemes: readonly string[] = ['on', 'off'];

// value: who reaches a port a program listens on that Spwn neither shares nor was told of, from the widest: anything
// the machine's network reaches, which needs its owner to say whether it should; the private network alone; or the
// machine alone.
export const needsYou = 'needs-you';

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

// value: the ports of a machine: whether its private shares are served over https or plain http; the shares, each with
// its audience and its link; the ports declared public by something outside Spwn; each entry of the private network the
// network did not take back yet, which Spwn asks it to remove again at every beat; and every other port a program
// listens on, by who reaches it, which `ports.list` alone reads and every other call answers empty.
export type Ports = {
    readonly declared: readonly Declared[];
    readonly https: boolean;
    readonly listening: readonly Listening[];
    readonly machine: string;
    readonly owed: readonly Owed[];
    readonly shares: readonly Shared[];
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
});

export const notAPort = new Mode({
    code: 'ports.not-a-port',
    repair: 'name the port by its number, such as 3000',
    type: declined,
    when: 'the port is not a number from 1 to 65535',
});

export const reserved = new Mode({
    code: 'ports.reserved',
    repair: 'serve the program on a port from 1024 up, then share that one',
    type: declined,
    when: "the port is the machine's ssh, 22, or a port of the system, below 1024, which Spwn never shares",
});

export const unknownAudience = new Mode({
    code: 'ports.unknown-audience',
    repair: 'name one of local, private or public after --to',
    type: declined,
    when: 'the audience is none of local, private and public',
});

export const unknownScheme = new Mode({
    code: 'ports.unknown-scheme',
    repair: 'say on for https:// links, or off for plain http://',
    type: declined,
    when: 'the word is neither on nor off',
});

export const unknownRoute = new Mode({
    code: 'ports.unknown-route',
    repair: 'name one of cloudflare-tunnel, tailscale-funnel or lan after --via',
    type: declined,
    when: 'the route is none of cloudflare-tunnel, tailscale-funnel and lan',
});

// invariant: a URL refused is said by the machine and the port it was given for, never by its own words, which may
// hold a secret.
export const badURL = new Mode({
    code: 'ports.bad-url',
    repair: 'give `--url` a URL such as `https://app.example.com/`, with no user and no password in it',
    type: declined,
    when: 'the URL is not an http or https URL with a host and no user in it, so nothing was declared',
});

export const noTailscale = new Mode({
    code: 'ports.no-tailscale',
    repair: 'add the plugin tailscale to the machine, sign it in, then share the port again',
    type: declined,
    when: 'sharing beyond the machine goes through Tailscale, which the machine does not have',
});

export const signedOut = new Mode({
    code: 'ports.signed-out',
    repair: 'run `tailscale status` on the machine and check the connection before sharing again',
    type: declined,
    when: 'Spwn could not confirm that Tailscale is signed in on this machine',
});

// invariant: a guest's Mac shares for it only when the guest clearly has no Tailscale of its own. One that is there and
// says anything but signed in or signed out is this refusal, so no network is chosen on a doubt.
export const unclear = new Mode({
    code: 'ports.tailscale-unclear',
    repair: 'run `tailscale status` on the machine, then start Tailscale there and sign it in; for a guest to be shared through its Mac instead, sign it out there or remove it',
    type: declined,
    when: 'Tailscale is on the machine and says neither signed in nor signed out, so nothing was shared',
});

export const taken = new Mode({
    code: 'ports.taken',
    repair: 'read `tailscale serve status` on the machine, take that entry back if it is yours, then share the port again',
    type: declined,
    when: 'the private network already serves something on that port, which Spwn never takes from it, so nothing was shared',
});

export const noFunnelPort = new Mode({
    code: 'ports.no-funnel-port',
    repair: 'unshare a public port of the machine, then share this one again',
    type: declined,
    when: 'the internet reaches a machine on three ports alone, 443, 8443 and 10000, and each serves something already',
});

export const notShared = new Mode({
    code: 'ports.not-shared',
    repair: 'nothing to do: `ports list --on <machine>` says what is shared',
    type: declined,
    when: 'Spwn does not share that port of the machine',
});

export const notDeclared = new Mode({
    code: 'ports.not-declared',
    repair: 'nothing to do: `ports list --on <machine>` says what is declared',
    type: declined,
    when: 'no declaration names that port of the machine',
});

export const stillShared = new Mode({
    code: 'ports.still-shared',
    repair: 'check that Tailscale runs on the machine; `ports list --on <machine>` says when the entry is gone',
    type: failed,
    when: 'the private network did not take back the entry that serves the port, so it is still reached as it was: Spwn asks it again at every beat, and gives the port to no other share until it goes',
});

export const refused = new Mode({
    code: 'ports.refused',
    repair: "do what Tailscale's words ask, such as making the machine's user its operator on Linux, then share the port again",
    type: failed,
    when: 'Tailscale refused to serve the port, in the words that follow, so nothing was shared',
});

export const unreadable = new Mode({
    code: 'ports.unreadable',
    repair: 'check that the machine is running, then run it again',
    type: failed,
    when: 'what the machine serves or listens on, or what Spwn keeps of its ports, could not be read, so nothing was changed',
});

const portInput = { port: { help: 'a port number', how: 'argument' } } as const;

export const list = {
    answers: portsDocument,
    errors: [unreadable],
    example: 'ports list --on build',
    inputs: {
        all: { help: 'also list the ports that listen on their machine only', how: 'switch' },
    },
    mark: 'reads',
    name: 'ports.list',
    summary:
        'List every listening port by who can reach it: needs you, public, private, this machine only.',
} as const;

export const share = {
    answers: portsDocument,
    confirm: (input: { readonly port: string }) => ({
        consequence: `port ${input.port} of the machine, reached by anyone on the internet once shared`,
    }),
    errors: [
        notAPort,
        reserved,
        unknownAudience,
        noTailscale,
        signedOut,
        unclear,
        taken,
        noFunnelPort,
        stillShared,
        refused,
        unreadable,
    ],
    example: 'ports share 3000 --on build --to public --confirm public',
    inputs: {
        port: { help: 'a port number', how: 'argument' },
        to: {
            help: 'who may reach it: local, private or public; private when not said',
            how: 'flag',
        },
    },
    mark: 'confirm',
    name: 'ports.share',
    summary:
        "Reserve a machine's port and share it, with the private network unless another audience is named; the link is printed before anything listens. A guest with no Tailscale signed in is shared through its Mac, which the answer names.",
    when: 'to',
    word: audience.public,
} as const;

export const https = {
    answers: portsDocument,
    errors: [unknownScheme, noTailscale, stillShared, refused, unreadable],
    example: 'ports https off --on mini',
    inputs: { state: { help: 'on or off', how: 'argument' } },
    mark: 'acts',
    name: 'ports.https',
    summary:
        "Make a machine's private links https:// with a certificate, or plain http://; a public link stays https://, the one scheme Funnel takes.",
} as const;

export const unshare = {
    answers: portsDocument,
    errors: [notAPort, notShared, stillShared, unreadable],
    example: 'ports unshare 3000 --on build',
    inputs: portInput,
    mark: 'acts',
    name: 'ports.unshare',
    summary: 'Stop sharing a port, and do not share it again until asked.',
} as const;

export const declare = {
    answers: portsDocument,
    errors: [notAPort, unknownRoute, badURL, unreadable],
    example: 'ports declare 8080 --on mini --via lan',
    inputs: {
        port: { help: 'a port number', how: 'argument' },
        via: {
            help: 'what exposes it: cloudflare-tunnel, tailscale-funnel or lan',
            how: 'flag',
        },
        url: { help: 'where it is reached', how: 'flag' },
    },
    mark: 'acts',
    name: 'ports.declare',
    summary: 'Say that a port is made public by something outside Spwn, so it is listed as such.',
} as const;

export const undeclare = {
    answers: portsDocument,
    errors: [notAPort, notDeclared, unreadable],
    example: 'ports undeclare 8080 --on mini',
    inputs: portInput,
    mark: 'acts',
    name: 'ports.undeclare',
    summary: 'Take a declaration back.',
} as const;
