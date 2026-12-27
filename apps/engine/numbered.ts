// value: bytes written in hexadecimal, two digits each.
export function hexOf(bytes: Uint8Array): string {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// value: the randomness the shipped engine draws from its kernel; an engine handed none numbers its operations in the
// order they are asked, as a proof's world asks for.
export type Random = (count: number) => Uint8Array;
