// value: the real sshd the story is told against, and how to be let in and to know it.
export interface Sshd {
    readonly host: string;
    readonly hostLine: string;
    readonly key: string;
    readonly pin: string;
    readonly port: number;
    readonly user: string;
}

// value: the throwaway world of a run: the device key the TypeScript door trusts and the peers dial with, and a real
// sshd that lets the same key in.
export interface World {
    readonly sshd: Sshd;
    readonly tsKey: string;
}

const record = (value: unknown, what: string): Record<string, unknown> => {
    if (typeof value !== 'object' || value === null) {
        throw new TypeError(`${what} is no object`);
    }
    return Object.fromEntries(Object.entries(value));
};

const word = (from: Record<string, unknown>, name: string): string => {
    const value = from[name];
    if (typeof value !== 'string') {
        throw new TypeError(`${name} is no text`);
    }
    return value;
};

const number = (from: Record<string, unknown>, name: string): number => {
    const value = from[name];
    if (typeof value !== 'number') {
        throw new TypeError(`${name} is no number`);
    }
    return value;
};

// value: the world `run.sh` hands the run in a file it removes after: throwaway keys and a real sshd; read as what it
// must be, never trusted.
export const worldOf = (text: string): World => {
    const parsed: unknown = JSON.parse(text);
    const read = record(parsed, 'the world');
    const sshd = record(read.sshd, 'the sshd');
    return {
        sshd: {
            host: word(sshd, 'host'),
            hostLine: word(sshd, 'hostLine'),
            key: word(sshd, 'key'),
            pin: word(sshd, 'pin'),
            port: number(sshd, 'port'),
            user: word(sshd, 'user'),
        },
        tsKey: word(read, 'tsKey'),
    };
};
