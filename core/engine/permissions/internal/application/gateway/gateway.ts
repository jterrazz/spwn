import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: what the window of the app told the engine of the permissions macOS charges it with, each by its name in
// one word. A permission it said nothing of is absent.
export type Told = { readonly told: (context: Context) => Promise<ReadonlyMap<string, string>> };

// value: where the engine holds what the window told, which a tell replaces whole.
export type Hears = Told & { readonly tell: (words: ReadonlyMap<string, string>) => void };

// value: the settings of this Mac, which open on one pane and give nothing.
export type Settings = { readonly open: (context: Context, pane: string) => Promise<void> };
