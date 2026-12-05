// value: one entry of the private network: the port it is served on there, whether the internet reaches it too,
// whether it is served over plain http rather than https, and the target it proxies to, which is the port of the
// machine it serves; and that port.
export type Entry = {
    readonly funnel: boolean;
    readonly plain?: boolean;
    readonly port: number;
    readonly served: number;
    readonly target: string;
};

// value: one port shared: its audience, its link, and the entry of the private network that serves it, none for a
// port the machine alone reaches.
export type Share = {
    readonly entry?: Entry;
    readonly link: string;
    readonly port: number;
    readonly to: string;
};

// value: one port declared public by something outside Spwn.
export type Declared = { readonly port: number; readonly url?: string; readonly via: string };

// value: why a word is no port Spwn shares.
export type Refusal = 'not-a-port' | 'reserved';

// value: the port of the machine's ssh, which a share never takes.
const ssh = 22;

// value: the first port that is no port of the system.
const unprivileged = 1024;

// value: the last port there is.
const highest = 65_535;

// invariant: a port is a number from 1 to 65535, written as digits alone.
export function port(word: string): number | undefined {
    if (!/^\d+$/u.test(word)) {
        return undefined;
    }
    const number = Number(word);
    return number >= 1 && number <= highest && String(number) === word ? number : undefined;
}

// invariant: a share takes a port from 1024 up: never the machine's ssh, never a port of the system.
export function shareable(word: string): number | Refusal {
    const number = port(word);
    if (number === undefined) {
        return 'not-a-port';
    }
    return number === ssh || number < unprivileged ? 'reserved' : number;
}

// value: where a port of the machine is reached on its own loopback, which is what the private network proxies to.
export function target(of: number): string {
    return `http://127.0.0.1:${String(of)}`;
}

// value: where a guest's port is reached from its Mac: the address the guest has on the network its Mac gives it.
export function reaching(address: string, of: number): string {
    const host = address.includes(':') ? `[${address}]` : address;
    return `http://${host}:${String(of)}`;
}

// invariant: an entry Spwn set proxies to the loopback of the machine that serves it, or, served by a guest's Mac, to
// the guest's address: an entry whose target is not its port's loopback is its Mac's.
export function onMac(entry: Entry): boolean {
    return entry.target !== target(entry.port);
}

// value: the ports of a Mac a share of its guests takes, from the lowest, and how many one guest holds at most, as the
// oracle reserved them (`catalog/ports.go:15`).
export const macPorts: readonly number[] = Array.from({ length: 1000 }, (_, at) => 40_000 + at);
export const mostPerGuest = 20;

// value: the ports the internet reaches a machine on through the private network, in the order a share takes them.
export const funnels: readonly number[] = [443, 8443, 10_000];

// invariant: two entries are one when every field is the same, an entry never served plain being served over https.
export function same(one: Entry, other: Entry): boolean {
    return (
        one.port === other.port &&
        one.served === other.served &&
        one.funnel === other.funnel &&
        (one.plain ?? false) === (other.plain ?? false) &&
        one.target === other.target
    );
}

// value: why a program a machine ran for the ports was cut off: it did not answer within its bound.
export function unanswered(command: readonly string[], bound: string): Error {
    return new Error(`\`${command.join(' ')}\` did not answer within ${bound}`);
}

// value: the line a person reads of a link the network printed as it served: the first that opens with `https://`,
// or `http://` for an entry served plain.
export function link(printed: string, plain: boolean): string {
    const scheme = plain ? 'http://' : 'https://';
    return (
        printed
            .split('\n')
            .map((line) => line.trim())
            .find((line) => line.startsWith(scheme)) ?? ''
    );
}
