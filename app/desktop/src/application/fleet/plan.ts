// value: what one step of a plan is for: the plugin it installs when it only installs one, whether a script of that
// value: plugin does it, whether it runs as root, and the engine's sentence.
// invariant: words for the owner alone. Only `installation` can match what a press approved.
export type Part = {
    readonly says: string;
    readonly plugin?: string;
    readonly root?: true;
    readonly script?: true;
    readonly version?: string;
};

// value: the plan an apply would run on one machine, as the engine read it: each step in its words, and the digest that
// value: names this plan alone, which the apply is then handed so that only the plan shown runs.
// value: `alone` is the one app the plan's step key of that name is about, so that key repairs that app and no other.
export type Plan = {
    readonly alone?: { readonly key: string; readonly plugin: string };
    readonly keys?: readonly string[];
    readonly holds?: { readonly file: string | undefined; readonly parts: readonly Part[] };
    readonly digest: string;
    readonly steps: readonly string[];
};
