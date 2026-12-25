import type { Answer, Kernel } from '../../../contract/kernel.ts';

// value: why a name could not be taken away, the system's word, or nothing when it is gone.
export async function stayed(kernel: Kernel, path: string): Promise<string | undefined> {
    const told = await kernel.boot.rm(path);
    return 'errno' in told ? kernel.named(told.errno) : undefined;
}

// invariant: a door is written only where no name is, through no link, readable and writable by this user alone, and
// a door written in part is taken away, so that no file but a whole door is ever left to be loaded. A door written
// whole answers the descriptor it was written through, still open: what is at its name when it is loaded is held to
// that file, whose number the system gives no other file while it is open.
export async function written(
    kernel: Kernel,
    path: string,
    bytes: Uint8Array,
): Promise<number | string> {
    const opened = await kernel.boot.openExclusive(path, 0o600);
    if ('errno' in opened) {
        return `refused: the door could not be written at ${path}: ${kernel.named(opened.errno)}`;
    }
    const fd = opened.value;
    let told: Answer<number> = { value: 0 };
    for (let at = 0; at < bytes.length && 'value' in told;) {
        told = await kernel.boot.write(fd, bytes.subarray(at), at, 'door');
        at += 'value' in told ? told.value : 0;
    }
    if ('value' in told) {
        return fd;
    }
    await kernel.boot.close(fd);
    const why = await stayed(kernel, path);
    const refused = `refused: the door could not be written at ${path}: ${kernel.named(told.errno)}`;
    return why === undefined
        ? refused
        : `${refused}, and the part written could not be taken away: ${why}`;
}
