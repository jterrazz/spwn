import type { Context } from '../../../kernel/confirmation/context.ts';

// value: the signatures of the code of this computer, read by `codesign` as a typed program of the door: one fixed
// command per read, never a shell, run with an empty environment. The path is from the root and clean; the code there
// is verified strictly first, and only code whose signature holds answers the team that signed it. Code not signed,
// whose signature does not hold, or that names no team is `system.unsigned`.
export type Signatures = { readonly team: (context: Context, path: string) => Promise<string> };
