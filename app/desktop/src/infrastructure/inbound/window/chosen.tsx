import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Choose } from '../../../../../../ui/components/package/src/index.ts';
import type { Choice, Choices } from '../../../application/gateway/engine.ts';
import type { Typed } from './typed.ts';

// value: what a field that is chosen says while the engine has not listed its choices, and once it could not.
const LISTING = 'Reading what the engine lists…';
const UNLISTED = 'Not read: the engine did not list them.';

// invariant: a field that is chosen is picked of what the engine lists for its call and input, asked once as the
// invariant: sheet opens and hung up as it closes; while nothing is listed, or nothing could be, it is closed and says
// invariant: so, and the sheet cannot be made (plan amendment 140 (a), QA-REAL part 3's R1).
export function Chosen({
    call,
    choices,
    field,
    picked,
    pick,
    refused,
}: {
    readonly call: string;
    readonly choices: Choices | undefined;
    readonly field: Typed;
    readonly pick: (value: string) => void;
    readonly picked: string;
    readonly refused: string | undefined;
}): ReactElement {
    const [listed, list] = useState<'listing' | 'unlisted' | readonly Choice[]>('listing');
    useEffect(() => {
        const hang = choices?.(call, field.input, (heard) => {
            list(heard ?? 'unlisted');
        });
        if (hang === undefined) {
            list('unlisted');
        }
        return hang;
    }, [call, choices, field.input]);
    const options = typeof listed === 'string' ? [] : listed;
    const empty = listed === 'listing' ? LISTING : UNLISTED;
    return (
        <Choose
            caption={field.label}
            hint={options.length === 0 ? empty : field.hint}
            label={field.label}
            options={options}
            pick={pick}
            picked={picked}
            {...(refused === undefined ? {} : { refused })}
        />
    );
}
