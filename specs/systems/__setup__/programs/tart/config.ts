import { createHash } from 'node:crypto';

export function sha(text: string | Uint8Array): Buffer {
    return createHash('sha256').update(text).digest();
}

function hex(bytes: Uint8Array): string {
    return [...bytes.subarray(0, 6)].map((byte) => byte.toString(16).padStart(2, '0')).join(':');
}

// value: a byte made the first of a locally administered unicast address: its lowest bit cleared, its second set.

function administered(byte: number): number {
    const even = byte - (byte % 2);
    return Math.floor(even / 2) % 2 === 1 ? even : even + 2;
}

function address(sum: Buffer): string {
    const mac = Buffer.from(sum.subarray(0, 6));
    mac[0] = administered(mac[0] ?? 0);
    return hex(mac);
}

// value: the frame of a machine identifier as `tart` writes it, a property list holding one UUID after it.

const frame = Buffer.concat([
    Buffer.from('bplist00', 'latin1'),
    Buffer.from([0xd1, 0x01, 0x02]),
    Buffer.from('TUUIDO', 'latin1'),
    Buffer.from([0x10, 0x10]),
]);

function cut(line: string): readonly [string, string, boolean] {
    const at = line.indexOf(' : ');
    return at === -1 ? [line, '', false] : [line.slice(0, at), line.slice(at + 3), true];
}

function base64(value: string): Buffer | undefined {
    return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u.test(value)
        ? Buffer.from(value, 'base64')
        : undefined;
}

// value: a UUID of version 4 drawn from a sum, its version and variant set as RFC 4122 sets them.

function identifier(sum: Buffer): Buffer {
    const id = Buffer.from(sum.subarray(6, 22));
    id[6] = ((id[6] ?? 0) % 16) + 64;
    id[8] = ((id[8] ?? 0) % 64) + 128;
    return id;
}

function redrawnIdentifier(key: string, value: string, id: Buffer): string | undefined {
    const raw = base64(value.replaceAll(/^[",]+|[",]+$/gu, ''));
    if (
        raw === undefined ||
        raw.length < frame.length + 16 ||
        !raw.subarray(0, frame.length).equals(frame)
    ) {
        return undefined;
    }
    id.copy(raw, frame.length);
    return `${key} : "${raw.toString('base64')}",`;
}

// value: the configuration of a clone: the source's, line for line, with its network address and its identifier drawn
// from the clone's name; a configuration without both lines is none a case laid.

export function redrawn(source: string, name: string): string | undefined {
    const sum = sha(name);
    let drawn = 0;
    const lines = source.split('\n').map((line): string | undefined => {
        const [key, value, found] = cut(line);
        if (key.trim() === '"macAddress"') {
            drawn += 1;
            return `${key} : "${address(sum)}",`;
        }
        if (key.trim() !== '"machineIdentifier"') {
            return line;
        }
        drawn += 1;
        return found ? redrawnIdentifier(key, value, identifier(sum)) : undefined;
    });
    return drawn === 2 && !lines.includes(undefined) ? lines.join('\n') : undefined;
}

// value: the configuration with its network address drawn anew from the one before, none without that line.

export function readdressed(config: string): string | undefined {
    let drawn = false;
    const lines = config.split('\n').map((line) => {
        const [key, value, found] = cut(line);
        if (!found || key.trim() !== '"macAddress"') {
            return line;
        }
        drawn = true;
        return `${key} : "${address(sha(value))}",`;
    });
    return drawn ? lines.join('\n') : undefined;
}
