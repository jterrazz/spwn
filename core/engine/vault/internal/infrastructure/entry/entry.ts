import { hold } from '../../../../../kernel/secret/value.ts';
import type { FieldDoor } from '../../../../system/contract/local.ts';
import { noField } from '../../../contract/modes.ts';
import type { Field } from '../../application/gateway/gateway.ts';

// value: ECANCELED as macOS numbers it, what the field answers when it was closed with nothing saved: by its owner, or
// by its own end after a minute.
const closed = -89;

// invariant: the door transfers the bytes it answers: they are copied once into the value held, then overwritten. A
// field closed is a value that holds nothing, and every other refusal is a field that could not be shown.
export function hidden(door: FieldDoor): Field {
    return {
        available: async () => await door.available(),
        typed: async (context, reason) => {
            if (context.signal.aborted) {
                throw noField.of('this Mac');
            }
            const told = await door.typed(reason);
            if ('value' in told) {
                try {
                    return hold('typed', told.value);
                } finally {
                    told.value.fill(0);
                }
            }
            if (told.status === closed) {
                return hold('typed', undefined);
            }
            throw noField.of('this Mac');
        },
    };
}
