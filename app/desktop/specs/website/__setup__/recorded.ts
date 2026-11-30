import type { Heard, Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';

// value: the recording of the engine of this tree, written by `app/specs` from what the program answers on its wire:
// each call the desktop asks, its input, and the line the engine wrote back.
const LOADED = import.meta.glob<unknown>('../../pages/engine.json', {
    eager: true,
    import: 'default',
});

type Asking = { readonly call: string; readonly input: unknown; readonly told: unknown };

function isAsking(value: unknown): value is Asking {
    return (
        typeof value === 'object' &&
        value !== null &&
        'call' in value &&
        'input' in value &&
        'told' in value
    );
}

const ASKINGS: readonly Asking[] = Object.values(LOADED).flatMap((file) =>
    Array.isArray(file) ? file.filter(isAsking) : [],
);

// value: what the socket writes for a call the recording does not hold, as the engine refuses a call it does not know.
const UNKNOWN = {
    failure: { code: 'call.unknown', when: 'the recording holds no answer to this call' },
};

/**
 * The socket of the engine of this tree, played back from its recording: each call is answered on a turn of its own
 * by the line the engine wrote for the same call and input, and a call it holds no line for is refused.
 */
export const recordedTransport: Transport = (call, input, heard) => {
    let hung = false;
    const asked = JSON.stringify(input);
    const found = ASKINGS.find(
        (asking) => asking.call === call && JSON.stringify(asking.input) === asked,
    );
    const line: Heard = { kind: 'line', line: JSON.stringify(found?.told ?? UNKNOWN) };
    queueMicrotask(() => {
        if (!hung) {
            heard(line);
        }
    });
    return () => {
        hung = true;
    };
};
