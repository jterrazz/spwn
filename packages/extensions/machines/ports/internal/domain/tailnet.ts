import { funnels, port } from './ports.ts';
import type { Entry } from './ports.ts';

type Fields = Readonly<Record<string, unknown>>;

// invariant: an entry is the one Spwn set only when it is served on the same port, to the same audience, by the
// same scheme, and proxies to the same target: an entry that differs in any is someone else's, and Spwn never
// takes it back.
function serves(on: Entry, entry: Entry): boolean {
    return (
        on.served === entry.served &&
        on.funnel === entry.funnel &&
        (on.plain ?? false) === (entry.plain ?? false) &&
        on.target === entry.target
    );
}

// value: what the private network serves of one machine, as `tailscale serve status --json` reads it.
export class Tailnet {
    readonly entries: readonly Entry[];

    constructor(entries: readonly Entry[]) {
        this.entries = entries;
    }

    has(entry: Entry): boolean {
        return this.entries.some((on) => serves(on, entry));
    }

    // value: the network once it serves that entry no more.
    without(entry: Entry): Tailnet {
        return new Tailnet(this.entries.filter((on) => !serves(on, entry)));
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

// invariant: a field is read as Go's decoding reads it into its type: null or left out is the field's zero value, and
// a value of another type is an error naming the field, never the zero value.
function fields(value: unknown, field: string): Fields {
    if (value === undefined || value === null) {
        return {};
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw new TypeError(`json: ${field} of \`tailscale serve status --json\` is no object`);
    }
    return Object.fromEntries(Object.entries(value));
}

function flag(value: unknown, field: string): boolean {
    if (value === undefined || value === null) {
        return false;
    }
    if (typeof value !== 'boolean') {
        throw new TypeError(`json: ${field} of \`tailscale serve status --json\` is no boolean`);
    }
    return value;
}

function word(value: unknown, field: string): string {
    if (value === undefined || value === null) {
        return '';
    }
    if (typeof value !== 'string') {
        throw new TypeError(`json: ${field} of \`tailscale serve status --json\` is no string`);
    }
    return value;
}

type Listened = { readonly funnel: boolean; readonly plain: boolean; readonly served: number };

function entriesOf(handlers: Fields, listened: Listened, at: string): readonly Entry[] {
    return Object.entries(handlers).map(([path, handler]) => {
        const where = `Web.${at}.Handlers.${path}`;
        const proxied = word(fields(handler, where).Proxy, `${where}.Proxy`);
        return {
            ...listened,
            port: 0,
            target: path === '/' ? proxied : `${path} ${proxied}`,
        };
    });
}

// invariant: each handler at the root of a listener is one entry, served on the listener's port, reached by the
// internet when Funnel is allowed on that listener, and over plain http when its port says HTTP; a handler on a path
// below the root is an entry too, which holds its port, and no share of Spwn serves one. What is no JSON object, or a
// field of another type than Tailscale writes, is an error, never an empty network.
export function read(output: string): Tailnet {
    const document = fields(JSON.parse(output), 'the answer');
    const tcp = fields(document.TCP, 'TCP');
    const allowed = fields(document.AllowFunnel, 'AllowFunnel');
    const entries = Object.entries(fields(document.Web, 'Web')).flatMap(([at, listener]) => {
        const said = at.includes(':') ? at.slice(at.indexOf(':') + 1) : '';
        const served = port(said);
        if (served === undefined) {
            throw new Error(`a listener on ${at} names no port`);
        }
        const handlers = fields(fields(listener, `Web.${at}`).Handlers, `Web.${at}.Handlers`);
        return entriesOf(
            handlers,
            {
                funnel: flag(allowed[at], `AllowFunnel.${at}`),
                plain: flag(fields(tcp[said], `TCP.${said}`).HTTP, `TCP.${said}.HTTP`),
                served,
            },
            at,
        );
    });
    for (const [at, value] of Object.entries(allowed)) {
        flag(value, `AllowFunnel.${at}`);
    }
    for (const [at, value] of Object.entries(tcp)) {
        flag(fields(value, `TCP.${at}`).HTTP, `TCP.${at}.HTTP`);
    }
    return new Tailnet(entries);
}
