const polynomial = 0xedb88320;

// value: the exclusive or of two bytes, bit by bit.
function xorByte(one: number, other: number): number {
    let told = 0;
    for (let bit = 1; bit < 0x100; bit *= 2) {
        told += Math.floor(one / bit) % 2 === Math.floor(other / bit) % 2 ? 0 : bit;
    }
    return told;
}

// value: the exclusive or of two words of 32 bits, a byte at a time through a table of every pair of bytes.
function xorWord(pairs: Uint8Array, one: number, other: number): number {
    let told = 0;
    for (let at = 1; at < 0x100000000; at *= 0x100) {
        const left = Math.floor(one / at) % 0x100;
        const right = Math.floor(other / at) % 0x100;
        told += (pairs[left * 0x100 + right] ?? 0) * at;
    }
    return told;
}

function pairsOf(): Uint8Array {
    const pairs = new Uint8Array(0x10000);
    for (let left = 0; left < 0x100; left += 1) {
        for (let right = 0; right < 0x100; right += 1) {
            pairs[left * 0x100 + right] = xorByte(left, right);
        }
    }
    return pairs;
}

function tableOf(pairs: Uint8Array): Float64Array {
    const table = new Float64Array(0x100);
    for (let index = 0; index < 0x100; index += 1) {
        let crc = index;
        for (let round = 0; round < 8; round += 1) {
            crc = crc % 2 === 1 ? xorWord(pairs, Math.floor(crc / 2), polynomial) : Math.floor(crc / 2);
        }
        table[index] = crc;
    }
    return table;
}

// value: the CRC-32 of bytes, as zip and gzip sum them (IEEE, reflected), in arithmetic alone.
export function crc32(bytes: Uint8Array): number {
    const pairs = pairsOf();
    const table = tableOf(pairs);
    let crc = 0xffffffff;
    for (const byte of bytes) {
        const index = pairs[(crc % 0x100) * 0x100 + byte] ?? 0;
        crc = xorWord(pairs, table[index] ?? 0, Math.floor(crc / 0x100));
    }
    return xorWord(pairs, crc, 0xffffffff);
}
