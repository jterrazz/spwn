// value: the nouns of the codes a unit says that are neither its name nor the noun of a call it publishes, each with
// the folder of the one unit that owns it: the codes the wire carries as the oracle said them, kept unchanged
// (PLAN-TS amendment 119 (b)). E-01 reads it.
export const owners: Readonly<Record<string, string>> = {
    engine: 'app/engine',
    keychain: 'core/engine/vault',
};
