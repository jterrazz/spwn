import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { SignIns } from '../../../composition.ts';
import { noSignIn } from '../../../contract/modes.ts';

// value: a field into which the owner types what a proof says, and the reasons it was shown with.
export class Field {
    readonly reasons: string[] = [];
    typing: Uint8Array | undefined;

    constructor(typing: Uint8Array | undefined) {
        this.typing = typing;
    }

    present = true;

    async available(): Promise<boolean> {
        return await Promise.resolve(this.present);
    }

    async typed(_context: Context, reason: string): Promise<Value> {
        this.reasons.push(reason);
        return await Promise.resolve(hold('typed', this.typing));
    }
}

// value: the sign-in of this Mac to each service, by its name.
export function signIns(signed: Readonly<Record<string, Uint8Array>>): SignIns {
    return {
        available: (service) => Object.hasOwn(signed, service),
        token: async (_context, service) => {
            const plain = signed[service];
            if (plain === undefined) {
                throw noSignIn.of(service);
            }
            return await Promise.resolve(hold(service, plain));
        },
    };
}
