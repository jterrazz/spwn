import type { Globals, Provider } from '../../../contract/provider.ts';
import { apt } from './apt.ts';
import { bun } from './bun.ts';
import { brew, cask } from './homebrew.ts';
import { mas } from './mas.ts';
import { mise } from './mise.ts';
import { pkg } from './package.ts';
import { script } from './script.ts';
import { uv } from './uv.ts';

// invariant: the one registry of the managers this build compiles, each by the key `install:` names it by: a key of
// `install:` no provider here owns is refused by the plugin API, which lists the same keys.
export const providers: ReadonlyMap<string, Provider> = new Map(
    [apt, brew, cask, mas, bun, uv, mise, pkg, script].map((one) => [one.key, one]),
);

// value: the provider of a key, none for a key this build compiles no provider for.
export function providerOf(key: string): Provider | undefined {
    return providers.get(key);
}

// invariant: a manager that keeps no record holds a name it lists as it compares names (`normal`): uv's `my-tool`
// is the `my_tool` an item writes.
export function listsName(globals: Globals, listed: readonly string[], name: string): boolean {
    const normal = globals.normal ?? ((one: string): string => one);
    return listed.some((one) => normal(one) === normal(name));
}

// value: whether two names are one package of a manager, as it compares names: mise's `node` is its `node@22`.
export function sameName(way: string, one: string, other: string): boolean {
    const normal = providers.get(way)?.globals?.normal ?? ((name: string): string => name);
    return normal(one) === normal(other);
}

// value: whether a manager's globals hold a name at what it asks: at the version its pin admits, for a manager that
// answers versions (`meets`); by the name alone otherwise.
export function holdsName(globals: Globals, listed: readonly string[], name: string): boolean {
    const { meets } = globals;
    return meets === undefined
        ? listsName(globals, listed, name)
        : listed.some((one) => meets(one, name));
}
