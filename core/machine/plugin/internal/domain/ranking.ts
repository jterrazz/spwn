import type { Method } from './method.ts';
import { providerOf } from './providers/registry.ts';
import type { Facts, Policy } from './resolution.ts';

// invariant: a word of a policy names a manager whole, every key it answers to, as `--manager` does (R3): `brew`
// covers casks and formulae, `cask` the casks alone.
export function coverer(words: readonly string[], key: string): string | undefined {
    const answers = providerOf(key)?.answers;
    return words.find((word) => word === key || word === answers);
}

export function covers(words: readonly string[], key: string): boolean {
    return coverer(words, key) !== undefined;
}

// value: whether a way's manager installs the very version it is asked for.
export function exact(one: Method): boolean {
    return providerOf(one.manager)?.can.versions === 'exact';
}

// value: where a way stands: `managers.prefer`'s order, a manager of exact versions last where nothing pins, rank, key.
function rankOf(
    key: string,
    prefer: readonly string[],
    pinned: boolean,
): readonly [number, number, number, string] {
    const at = prefer.findIndex((word) => covers([word], key));
    const unasked = !pinned && providerOf(key)?.can.versions === 'exact' ? 1 : 0;
    return [at === -1 ? prefer.length : at, unasked, providerOf(key)?.rank ?? 100, key];
}

// invariant: a manager of exact versions, mise, is the way of an item a file pins a version or a manager to; asked
// for neither, it brings no version of its own, so it ranks after every other way the item names, a script
// included, unless `managers.prefer` orders it: Bun is installed by its maker's script, and by mise only where a file
// pins it there.
export function before(policy: Policy): (a: Method, b: Method) => number {
    const pinned = policy.version !== undefined || policy.via !== undefined;
    return (a, b) => {
        const [one, other] = [
            rankOf(a.manager, policy.prefer, pinned),
            rankOf(b.manager, policy.prefer, pinned),
        ];
        return (
            one[0] - other[0] ||
            one[1] - other[1] ||
            one[2] - other[2] ||
            (one[3] < other[3] ? -1 : one[3] > other[3] ? 1 : 0)
        );
    };
}

// invariant: the manager an app says it is installed by wins over one that is there, but never over the file: a `via`, a
// version, or a manager of the app under `managers.prefer` decides alone.
export function preferred(
    ways: readonly Method[],
    { failing, prefers }: Facts,
    { prefer, version, via }: Policy,
): Method | undefined {
    const ruled = [via, version].some((one) => one !== undefined);
    return ruled || ways.some((one) => covers(prefer, one.manager))
        ? undefined
        : ways.find((one) => one.manager === prefers && failing?.has(one.manager) !== true);
}
