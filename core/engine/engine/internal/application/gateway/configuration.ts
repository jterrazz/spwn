import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the sections of the file of the configuration, each its keys as written; no file is no section.
export type Sections = ReadonlyMap<string, ReadonlyMap<string, string>>;

// value: where the configuration of the program is written, above the defaults its units declare: one file. It is the
// only contract that reads it, and it reads no variable of the environment.
export type Configuration = { readonly file: (context: Context) => Promise<Sections> };
