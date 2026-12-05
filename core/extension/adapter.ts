import { closed } from './closed.ts';
import type { Machine, Role, Traits } from './machine.ts';

// value: where an adapter is placed (plan amendment 159): a layer of systems, `any`, `unix`, a system as `linux` or
// `macos`, or a distribution as `ubuntu` or `debian`; and, when only one role of machine has it, that role.
export type On = { readonly system: string; readonly role?: Role };

// value: one adapter of a part: where it is placed, and what it makes for a machine there. One with no `make` only
// says where the extension applies, and gives nothing.
export type Adapter<Port> = {
    readonly on: On;
    readonly make?: (machine: Machine) => Port;
};

// value: one part of an extension that varies by system or by role, by its name, with its adapters: the engine takes
// the most specific of them a machine's facts resolve. A part marked optional that resolves nowhere is a part the
// machine lacks; any other makes the extension apply nowhere it does not resolve.
export type Adapted<Port = unknown> = {
    readonly name: string;
    readonly optional?: boolean;
    readonly by: readonly Adapter<Port>[];
};

// value: an adapted part as a handler reaches it: the port the most specific adapter makes for the machine, none where
// no adapter resolves or the one that resolves makes nothing.
export type Adapting<Port> = Adapted<Port> & {
    readonly of: (machine: Machine) => Port | undefined;
};

// value: every field an adapted part is, and every field of where one is placed.
export const adaptedFields: readonly string[] = ['name', 'optional', 'by', 'of'];
export const adapterFields: readonly string[] = ['on', 'make'];

// invariant: a selector is lowercase words joined by `-`, `<system>` or `<system>.<role>`, the role `host` or `guest`.
const selector = /^(?<system>[a-z][a-z0-9-]*)(?:\.(?<role>host|guest))?$/u;

// value: where a selector, as `extension.yaml` writes it, places an adapter; none for a selector that is not one.
export function placeOf(written: string): On | undefined {
    const groups = selector.exec(written)?.groups;
    if (groups?.system === undefined) {
        return undefined;
    }
    const { role, system } = groups;
    return role === 'host' || role === 'guest' ? { role, system } : { system };
}

// value: the selector of a place, as `extension.yaml` writes it.
export function selectorOf(place: On): string {
    return place.role === undefined ? place.system : `${place.system}.${place.role}`;
}

// invariant: a selector that is not one is refused as it is written, so a misspelt place never reads as none.
export function on<Port>(written: string, make?: (machine: Machine) => Port): Adapter<Port> {
    const place = placeOf(written);
    if (place === undefined) {
        throw new TypeError(
            `on: ${JSON.stringify(written)} is no selector; write a system in lowercase words, then \`.host\` or \`.guest\` when one role alone has it`,
        );
    }
    return make === undefined ? { on: place } : { make, on: place };
}

// value: the systems a machine's facts place it in, the most specific first: its distribution, the ones it is like, its
// system, then `unix` and `any`; each once, an empty one dropped. A Mac is `macos`, `unix`, `any`.
export function chainOf(facts: Traits): readonly string[] {
    const chain: string[] = [];
    for (const system of [facts.distro, ...facts.like, facts.system, 'unix', 'any']) {
        if (system !== '' && !chain.includes(system)) {
            chain.push(system);
        }
    }
    return chain;
}

// invariant: of the adapters placed in the machine's chain, on its role or on none, the one whose system comes first in
// the chain wins, and on one system the one that names the role wins over the one that does not; none is left where
// none is placed there.
export function resolve<Port>(
    by: readonly Adapter<Port>[],
    facts: Traits,
): Adapter<Port> | undefined {
    const chain = chainOf(facts);
    const rank = (adapter: Adapter<Port>): number =>
        chain.indexOf(adapter.on.system) * 2 + (adapter.on.role === undefined ? 1 : 0);
    return by
        .filter(
            (adapter) =>
                chain.includes(adapter.on.system) &&
                (adapter.on.role === undefined || adapter.on.role === facts.role),
        )
        .toSorted((one, other) => rank(one) - rank(other))[0];
}

// invariant: an extension applies to a machine when every part it adapts that is not optional resolves there; one that
// adapts nothing applies to every machine.
export function applies(
    extension: { readonly adapters?: readonly Adapted[] },
    facts: Traits,
): boolean {
    return (extension.adapters ?? []).every(
        (part) => part.optional === true || resolve(part.by, facts) !== undefined,
    );
}

// value: an adapted part, its adapters each placed by `on`, which a handler asks for the port of a machine through
// `of`, so it never casts: the same resolution the engine lists the extension's pages by.
export function adapted<Port>(
    name: string,
    by: readonly Adapter<Port>[],
    options: { readonly optional?: boolean } = {},
): Adapting<Port> {
    return {
        by,
        name,
        of: (machine) => resolve(by, machine.facts())?.make?.(machine),
        ...(options.optional === true ? { optional: true } : {}),
    };
}

// invariant: one adapted part is sound: its fields and its adapters' are the ones the API names, it has one adapter at
// least, no two placed alike, each placed on a selector, and either every adapter makes its port or none does.
function soundPart(maker: string, part: Adapted): string | undefined {
    closed(maker, 'an adapted part', part, adaptedFields);
    for (const adapter of part.by) {
        closed(maker, 'an adapter', adapter, adapterFields);
    }
    const places = part.by.map((adapter) => selectorOf(adapter.on));
    const wrong = places.find((place) => placeOf(place) === undefined);
    const twice = places.find((place, at) => places.indexOf(place) !== at);
    const making = part.by.filter((adapter) => adapter.make !== undefined).length;
    if (places.length === 0) {
        return 'has no adapter';
    }
    if (wrong !== undefined) {
        return `is placed on ${JSON.stringify(wrong)}, which is no selector`;
    }
    if (twice !== undefined) {
        return `has two adapters on ${twice}`;
    }
    return making !== 0 && making !== part.by.length
        ? 'makes its port on some adapters and not on others'
        : undefined;
}

// invariant: the adapted parts of an extension are each sound and named once in lowercase words; the sentence names
// the maker, the part and why.
export function soundParts(maker: string, parts: readonly Adapted[] = []): void {
    const names = new Set<string>();
    for (const part of parts) {
        if (!/^[a-z][a-z0-9-]*$/u.test(part.name) || names.has(part.name)) {
            throw new TypeError(
                `${maker}: the adapted part ${JSON.stringify(part.name)} is named twice, or not in lowercase words`,
            );
        }
        names.add(part.name);
        const why = soundPart(maker, part);
        if (why !== undefined) {
            throw new TypeError(`${maker}: the adapted part ${part.name} ${why}`);
        }
    }
}
