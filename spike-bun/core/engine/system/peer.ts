import { dlopen, FFIType, ptr } from 'bun:ffi';

type Asked = {
    readonly at: number;
    readonly level: number;
    readonly library: string;
    readonly option: number;
    readonly size: number;
};

// value: how the kernel of each system is asked who the peer of a local socket is: Linux answers a `ucred`, whose
// second number is the user; macOS an `xucred`, whose second number is the user too.
const kernels: Readonly<Record<string, Asked>> = {
    darwin: { at: 4, level: 0, library: 'libSystem.B.dylib', option: 1, size: 76 },
    linux: { at: 4, level: 1, library: 'libc.so.6', option: 17, size: 12 },
};

// invariant: the user the peer of a local socket runs as is what the kernel says, asked of the socket itself; a
// system this build does not know, a socket with no number, or a kernel that does not answer, reads no peer, so the
// one who asks answers none.
export function peer(socket: number): number | undefined {
    const kernel = kernels[process.platform];
    if (kernel === undefined || !Number.isInteger(socket) || socket < 0) {
        return undefined;
    }
    const libc = dlopen(kernel.library, {
        getsockopt: {
            args: [FFIType.i32, FFIType.i32, FFIType.i32, FFIType.ptr, FFIType.ptr],
            returns: FFIType.i32,
        },
    });
    try {
        const held = new Uint8Array(kernel.size);
        const size = new Uint32Array([kernel.size]);
        if (
            libc.symbols.getsockopt(socket, kernel.level, kernel.option, ptr(held), ptr(size)) !== 0
        ) {
            return undefined;
        }
        return new DataView(held.buffer).getUint32(kernel.at, true);
    } finally {
        libc.close();
    }
}
