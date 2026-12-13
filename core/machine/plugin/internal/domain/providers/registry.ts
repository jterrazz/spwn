import type { Provider } from '../../../contract/provider.ts';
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
