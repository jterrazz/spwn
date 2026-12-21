import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { noField, noSignIn } from '../../../contract/modes.ts';
import type { Field, SignIns } from '../../application/gateway/gateway.ts';

export type FieldDoor = {
    readonly vaultFieldAvailable: () => unknown;
    readonly vaultField: (reason: string) => unknown;
};

export type Handoff = {
    readonly available: () => boolean;
    readonly take: () => Promise<Uint8Array>;
};

// invariant: the input transfers ownership of its buffer. A Buffer slice can alias it.
function take(name: string, answer: unknown): Value {
    if (!(answer instanceof Uint8Array)) {
        throw new TypeError('no private input');
    }
    try {
        return hold(name, Uint8Array.from(answer));
    } finally {
        answer.fill(0);
    }
}

export function hidden(door: FieldDoor): Field {
    return {
        available: () => door.vaultFieldAvailable() === 1,
        typed: async (context, reason) => {
            if (context.signal.aborted) {
                throw noField.of('this Mac');
            }
            return take('typed', await door.vaultField(reason));
        },
    };
}

export function githubSignIn(github: Handoff): SignIns {
    return {
        available: (service) => service === 'github' && github.available(),
        token: async (context, service) => {
            if (service !== 'github' || context.signal.aborted) {
                throw noSignIn.of(service);
            }
            return take(service, await github.take());
        },
    };
}
