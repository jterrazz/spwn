import {
    createHash,
    createPrivateKey,
    createPublicKey,
    generateKeyPairSync,
    sign,
} from 'node:crypto';
import type { KeyObject } from 'node:crypto';

import type { Asked, EnclaveDoor, Kept } from '../../../../../system/contract/local.ts';

const refusedByTheToken = { status: -3 } as const;
const unimplemented = { status: -4 } as const;
const sealed = 32;

function summed(bytes: Uint8Array): Uint8Array {
    const sum = createHash('sha256').update(bytes).digest();
    return Uint8Array.from(sum);
}

function restored(wrapping: Uint8Array): KeyObject | undefined {
    const held = Buffer.from(wrapping.subarray(sealed));
    if (Buffer.compare(wrapping.subarray(0, sealed), summed(held)) !== 0) {
        return undefined;
    }
    try {
        return createPrivateKey({ format: 'der', key: held, type: 'pkcs8' });
    } catch {
        return undefined;
    }
}

function pointOf(key: KeyObject): Uint8Array {
    const { x, y } = createPublicKey(key).export({ format: 'jwk' });
    const left = Buffer.from(x ?? '', 'base64url');
    const right = Buffer.from(y ?? '', 'base64url');
    return Uint8Array.from([4, ...left, ...right]);
}

// value: the door's acts on an enclave, held in the memory of the process: a wrapping is the key sealed by its sum,
// so one altered anywhere is refused as the token refuses it. `none` is a system with no enclave; `made` counts the
// keys made, `asked` holds every reason the sheet was shown, `answer` is what its owner answers, and `signs` false is an
// enclave that refuses every signature.
export class Enclave implements EnclaveDoor {
    answer: Asked = 'accepted';
    readonly asked: string[] = [];
    made = 0;
    none = false;
    signs = true;

    async ask(reason: string): Promise<Asked> {
        this.asked.push(reason);
        return await Promise.resolve(this.answer);
    }

    async create(): Promise<Kept<Uint8Array>> {
        if (this.none) {
            return await Promise.resolve(unimplemented);
        }
        this.made += 1;
        const pair = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const held = pair.privateKey.export({ format: 'der', type: 'pkcs8' });
        return await Promise.resolve({ value: Uint8Array.from([...summed(held), ...held]) });
    }

    async public(wrapping: Uint8Array): Promise<Kept<Uint8Array>> {
        const key = restored(wrapping);
        return await Promise.resolve(
            key === undefined ? refusedByTheToken : { value: pointOf(key) },
        );
    }

    async sign(wrapping: Uint8Array, message: Uint8Array): Promise<Kept<Uint8Array>> {
        const key = restored(wrapping);
        if (key === undefined || !this.signs) {
            return await Promise.resolve(refusedByTheToken);
        }
        const signature = sign('sha256', message, { dsaEncoding: 'der', key });
        return await Promise.resolve({ value: Uint8Array.from(signature) });
    }
}
