import type { Asked, EnclaveDoor } from '../../../contract/enclave.ts';
import type { Kept } from '../../../contract/kernel.ts';

// value: the enclave's verbs of the addon, as it answers them: bytes, or the framework's number below zero; and the
// sheet's, a promise of 0, 1 or 2.
export type EnclaveVerbs = {
    readonly enclaveCreate: () => unknown;
    readonly enclavePublic: (wrapping: Uint8Array) => unknown;
    readonly enclaveSign: (wrapping: Uint8Array, message: Uint8Array) => unknown;
    readonly presenceAsk: (reason: string) => unknown;
};

// value: the enclave's acts of the door loaded: each of a key answers at once, the sheet when its owner answered it.
export type EnclaveActs = {
    readonly ask: (reason: string) => Promise<Asked>;
    readonly create: () => Kept<Uint8Array>;
    readonly public: (wrapping: Uint8Array) => Kept<Uint8Array>;
    readonly sign: (wrapping: Uint8Array, message: Uint8Array) => Kept<Uint8Array>;
};

// value: errSecDecode, what an act of the enclave answers that the door did not answer as one.
const undecoded = -26_275;

// invariant: what no act of the enclave is known to answer is a refusal too, and never a key or a signature.
function held(told: unknown): Kept<Uint8Array> {
    if (told instanceof Uint8Array && told.length > 0) {
        return { value: Uint8Array.from(told) };
    }
    return {
        status: typeof told === 'number' && Number.isInteger(told) && told < 0 ? told : undecoded,
    };
}

// invariant: only the sheet's own 0 accepts and only its own 1 declines: a promise that fails, an answer that is no
// promise and any other number are nobody there, never the owner's word.
async function answered(told: unknown): Promise<Asked> {
    try {
        const answer: unknown = told instanceof Promise ? await told : undefined;
        if (answer === 0) {
            return 'accepted';
        }
        return answer === 1 ? 'declined' : 'absent';
    } catch {
        return 'absent';
    }
}

// value: the enclave's acts handed as promises, each act of a key run at once.
export function promisedEnclave(acts: EnclaveActs): EnclaveDoor {
    return {
        ask: async (reason) => await acts.ask(reason),
        create: async () => await Promise.resolve(acts.create()),
        public: async (wrapping) => await Promise.resolve(acts.public(wrapping)),
        sign: async (wrapping, message) => await Promise.resolve(acts.sign(wrapping, message)),
    };
}

export function enclaveOf(native: EnclaveVerbs): EnclaveActs {
    return {
        ask: async (reason) => await answered(native.presenceAsk(reason)),
        create: () => held(native.enclaveCreate()),
        public: (wrapping) => held(native.enclavePublic(wrapping)),
        sign: (wrapping, message) => held(native.enclaveSign(wrapping, message)),
    };
}
