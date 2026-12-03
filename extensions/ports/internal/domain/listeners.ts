import { reachOf, widest } from './address.ts';
import type { Reach } from './address.ts';
import { port } from './ports.ts';

// value: one port a program of the machine listens on, and each address it listens at, `*` for every interface.
export class Listener {
    readonly port: number;
    readonly on: readonly string[];

    constructor(listened: number, on: readonly string[]) {
        this.port = listened;
        this.on = on;
    }

    // value: who reaches the port, the widest of its addresses.
    reach(): Reach {
        return widest(this.on.map((address) => reachOf(address)));
    }
}

// value: what a machine prints of its listeners, by the program that lists them on its kernel: `ss -Hltn` on Linux,
// `lsof -nP -iTCP -sTCP:LISTEN -Fn` on a Mac.
export const lists: Readonly<Record<string, readonly string[]>> = {
    Darwin: ['lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fn'],
    Linux: ['ss', '-Hltn'],
};

// value: the address and port a line of a listing names, none for a line that names no listener.
function localOf(kernel: string, line: string): string | undefined {
    if (kernel === 'Linux') {
        const fields = line.split(/\s+/u).filter(Boolean);
        if (fields.length === 0) {
            return undefined;
        }
        if (fields.length < 4) {
            throw new Error(`a line of \`ss\` names no address: ${line}`);
        }
        return fields[3];
    }
    if (kernel === 'Darwin') {
        return line.startsWith('n') ? line.slice(1) : undefined;
    }
    throw new Error(`no program lists the listeners of a kernel ${kernel}`);
}

function addressOf(local: string): readonly [address: string, listened: number] {
    const split = local.lastIndexOf(':');
    const listened = split === -1 ? undefined : port(local.slice(split + 1));
    if (listened === undefined) {
        throw new Error(`a listener names no port: ${local}`);
    }
    const bare = local.slice(0, split).replaceAll(/^[[\]]+|[[\]]+$/gu, '');
    const zone = bare.indexOf('%');
    const address = zone === -1 ? bare : bare.slice(0, zone);
    return [address === '0.0.0.0' || address === '::' ? '*' : address, listened];
}

function byBytes(one: string, other: string): number {
    if (one === other) {
        return 0;
    }
    return one < other ? -1 : 1;
}

// invariant: each listener is the address and port of a line: the fourth column of `ss`, or a line of `lsof` that
// opens with `n`. An address in brackets loses them, one with a zone loses its zone, and every interface, `0.0.0.0`,
// `::` or `*`, is written `*`. The ports come in their order, each address once; a line that names no port is an
// error, never a port that does not listen.
export function listeners(kernel: string, output: string): readonly Listener[] {
    const at = new Map<number, string[]>();
    for (const line of output.split('\n').map((one) => one.trim())) {
        const local = localOf(kernel, line);
        if (local === undefined) {
            continue;
        }
        const [address, listened] = addressOf(local);
        const on = at.get(listened) ?? [];
        if (!on.includes(address)) {
            at.set(listened, [...on, address]);
        }
    }
    return [...at.keys()]
        .toSorted((a, b) => a - b)
        .map((listened) => new Listener(listened, (at.get(listened) ?? []).toSorted(byBytes)));
}
