import type { Globals, Provider } from '../../../contract/provider.ts';
import { apt } from './apt.ts';
import { bun } from './bun.ts';
import { brew, cask } from './homebrew.ts';
import { script } from './script.ts';
import { uv } from './uv.ts';

// invariant: the one registry of the managers this build compiles, each by the key `from:` names it by: a key of
// `from:` no provider here owns is refused by the plugin API, which lists the same keys.
export const providers: ReadonlyMap<string, Provider> = new Map(
    [apt, brew, cask, bun, uv, script].map((one) => [one.key, one]),
);

// value: the provider of a key, none for a key this build compiles no provider for.
export function providerOf(key: string): Provider | undefined {
    return providers.get(key);
}

// invariant: a name an item writes is held by a manager that keeps no record when the manager lists it, compared as
// that manager compares names (`normal`): a tool written `my_tool` that uv lists as `my-tool` is held, so it is never
// installed again, nor a second copy by another manager.
export function listsName(globals: Globals, listed: readonly string[], name: string): boolean {
    const normal = globals.normal ?? ((one: string): string => one);
    return listed.some((one) => normal(one) === normal(name));
}
