// value: the nouns of the codes a unit says that are neither its name nor the noun of a call it publishes, each with
// the folder of the one unit that owns it: the codes the wire carries, kept unchanged. E-01 reads it.
export const owners: Readonly<Record<string, string>> = {
    engine: 'apps/engine',
    keychain: 'packages/core/engine/vault',
};
