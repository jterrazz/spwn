// value: the one shape of a mark, which the process of the desktop lets back to the engine: eight bytes in hexadecimal.
export function markBy(digest: Uint8Array): string {
    return [...digest.subarray(0, 8)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function isMark(text: string): boolean {
    return /^[0-9a-f]{16}$/u.test(text);
}
