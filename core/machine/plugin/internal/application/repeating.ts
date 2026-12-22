import type { Ran } from '../../../../extension/machine.ts';
import { shownAddresses, withoutAddress } from '../../../../kernel/secret/address.ts';
import type { Act } from './planning.ts';

// value: what a step printed, as Spwn repeats it: with no hidden part of the address it was handed, nor, for apt, of the
// address of a package list.
export function repeated(act: Act, ran: Ran): Ran {
    const { exact, from, refreshes } = act;
    const said = (text: string): string => {
        if (from !== undefined) {
            return withoutAddress(text, from);
        }
        return refreshes === true || exact?.way === 'apt' ? shownAddresses(text) : text;
    };
    return {
        ...ran,
        output: said(ran.output),
        ...(ran.errors === undefined ? {} : { errors: said(ran.errors) }),
    };
}
