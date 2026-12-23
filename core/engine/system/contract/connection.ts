// value: one connection accepted on a socket: its bytes read, nothing once it ended; bytes written in order; its
// closing once what waits is written; its cutting, which drops what waits; how many bytes wait for its reader; its
// settling, once closed with nothing left waiting, or cut; and the runtime's own socket, whose peer the door is asked.
export type Connection = {
    readonly close: () => void;
    readonly cut: () => void;
    readonly raw: object;
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly settled: () => Promise<void>;
    readonly waiting: () => number;
    readonly write: (bytes: Uint8Array) => void;
};
