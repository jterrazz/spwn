import { strict } from '../../../../extension/strict.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { observedSettings } from '../../../overview/contract/manual.ts';

export type Declared = (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

export type Expected = (
    context: Context,
    machine: string,
    file: string,
) => Promise<ReadonlyMap<string, string>>;

const checks = wire.map(wire.text());
const settings = wire.map(wire.any());

// invariant: compare the expectations the overview reads. Checks inherit by leaf, while the
// manual evidence comes only from the effective settings. No plugin or guest is consulted.
export function expectations(declared: Declared): Expected {
    return async (context, machine, file) => {
        const [from, raw] = await declared(context, machine, 'checks', true);
        const [source, values] = await declared(context, machine, 'settings');
        if (from !== file || source !== file) {
            return new Map();
        }
        const wanted = new Map(
            Object.entries(raw === '' || raw === 'null' ? {} : strict(raw, checks)),
        );
        const manual = values === '' || values === 'null' ? {} : strict(values, settings);
        for (const name of observedSettings) {
            wanted.delete(name);
            const value = manual[name];
            if (typeof value === 'string') {
                wanted.set(name, value);
            }
        }
        return wanted;
    };
}
