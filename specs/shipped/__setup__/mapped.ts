// value: a part of a program its system maps whole: where it stands in the file, how long, and at which address.
export type Mapped = { readonly address: number; readonly from: number; readonly size: number };

function elf(held: Buffer): readonly Mapped[] {
    const table = Number(held.readBigUInt64LE(32));
    return Array.from({ length: held.readUInt16LE(56) }, (_, one) => table + one * 56)
        .filter((at) => held.readUInt32LE(at) === 1)
        .map((at) => ({
            address: Number(held.readBigUInt64LE(at + 16)),
            from: Number(held.readBigUInt64LE(at + 8)),
            size: Number(held.readBigUInt64LE(at + 32)),
        }));
}

function mach(held: Buffer): readonly Mapped[] {
    const parts: Mapped[] = [];
    let at = 32;
    for (let left = held.readUInt32LE(16); left > 0; left -= 1) {
        if (held.readUInt32LE(at) === 0x19) {
            parts.push({
                address: Number(held.readBigUInt64LE(at + 24)),
                from: Number(held.readBigUInt64LE(at + 40)),
                size: Number(held.readBigUInt64LE(at + 48)),
            });
        }
        at += held.readUInt32LE(at + 4);
    }
    return parts;
}

// value: the system a program is for, by how its file begins.
export function systemOf(held: Buffer): 'linux' | 'macos' {
    return held.length > 4 && held.readUInt32LE(0) === 0xfe_ed_fa_cf ? 'macos' : 'linux';
}

// value: the parts of a program for arm64, of Linux (ELF) or of macOS (Mach-O); none of any other file.
export function mapped(held: Buffer): readonly Mapped[] {
    if (held.length < 64) {
        return [];
    }
    if (held.readUInt32BE(0) === 0x7f_45_4c_46 && held.readUInt16LE(18) === 183) {
        return elf(held);
    }
    return systemOf(held) === 'macos' && held.readUInt32LE(4) === 0x01_00_00_0c ? mach(held) : [];
}
