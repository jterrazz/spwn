import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: one permission of this Mac, as the permissions brick reads it: its name, why it is asked, where it is given,
// how it stands, and whether a part of the work stops without it.
export type Permission = {
    readonly name: string;
    readonly place: string;
    readonly reason: string;
    readonly required: boolean;
    readonly state: string;
};

// value: what this Mac gives Spwn, read for the needs it raises, and the one call that asks for a permission there.
export type Mac = {
    readonly ask: (context: Context, permission: string) => Promise<string>;
    readonly permissions: (context: Context) => Promise<readonly Permission[]>;
};
