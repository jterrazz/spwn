import { funnels, port } from './ports.ts';
import type { Entry } from './ports.ts';

type Fields = Readonly<Record<string, unknown>>;

// value: what the private network serves of one machine, as `tailscale serve status --json` reads it.
export class Tailnet {
    readonly entries: readonly Entry[];

    constructor(entries: readonly Entry[]) {
        this.entries = entries;
    }

    // invariant: an entry is the one Spwn set only when it is served on the same port, to the same audience, by the
    // same scheme, and proxies to the same target: an entry that differs in any is someone else's, and Spwn never
    // takes it back.
    has(entry: Entry): boolean {
        return this.entries.some(
            (on) =>
                on.served === entry.served &&
                on.funnel === entry.funnel &&
                (on.plain ?? false) === (entry.plain ?? false) &&
                on.target === entry.target,
        );
    }

    // invariant: a port that serves anything, Spwn's, someone else's or stale, is given to no share.
    holds(served: number): boolean {
        return this.entries.some((on) => on.served === served);
    }

    // invariant: a public share takes the first port the internet reaches that nothing serves, none when each serves.
    funnel(): number | undefined {
        return funnels.find((one) => !this.holds(one));
    }
}

function fields(value: unknown): Fields {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return {};
    }
    return Object.fromEntries(Object.entries(value));
}

function said(output: string): Fields {
    const parsed: unknown = JSON.parse(output);
    if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
        throw new TypeError('json: what `tailscale serve status --json` printed is no object');
    }
    return fields(parsed);
}

type Listened = { readonly funnel: boolean; readonly plain: boolean; readonly served: number };

function entriesOf(handlers: Fields, listened: Listened): readonly Entry[] {
    return Object.entries(handlers).map(([path, handler]) => {
        const proxy = fields(handler).Proxy;
        const proxied = typeof proxy === 'string' ? proxy : '';
        return {
            ...listened,
            port: 0,
            target: path === '/' ? proxied : `${path} ${proxied}`,
        };
    });
}

// invariant: each handler at the root of a listener is one entry, served on the listener's port, reached by the
// internet when Funnel is allowed on that listener, and over plain http when its port says HTTP; a handler on a path
// below the root is an entry too, which holds its port, and no share of Spwn serves one. What is no JSON object is an
// error, never an empty network.
export function read(output: string): Tailnet {
    const document = said(output);
    const tcp = fields(document.TCP);
    const allowed = fields(document.AllowFunnel);
    const entries = Object.entries(fields(document.Web)).flatMap(([at, listener]) => {
        const word = at.includes(':') ? at.slice(at.indexOf(':') + 1) : '';
        const served = port(word);
        if (served === undefined) {
            throw new Error(`a listener on ${at} names no port`);
        }
        return entriesOf(fields(fields(listener).Handlers), {
            funnel: allowed[at] === true,
            plain: fields(tcp[word]).HTTP === true,
            served,
        });
    });
    return new Tailnet(entries);
}
