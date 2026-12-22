const whys = {
    file: 'its user may not read it',
    folder: 'its user may not write in it',
    room: 'it could not be written, its disk may be full',
} as const;

// value: why a file or a folder of its own user is not open to them: its mode takes the right from them, or its disk
// has no room for what is written.
export class ShutError extends Error {
    readonly kind: keyof typeof whys;

    constructor(kind: keyof typeof whys) {
        super(whys[kind]);
        this.name = 'ShutError';
        this.kind = kind;
    }
}
