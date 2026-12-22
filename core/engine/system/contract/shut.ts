const whys = {
    copy: 'it is not there, and the copy a repair made of it is',
    file: 'its user may not read it',
    folder: 'its user may not write in it',
    mode: 'the machine would not change the mode of its copy',
    room: 'it could not be written, its disk may be full',
} as const;

// value: why a file or a folder of its own user is not open to them: its mode takes the right from them, its disk
// has no room for what is written or keeps no mode, or a repair of it was cut before its copy took its name.
export class ShutError extends Error {
    readonly kind: keyof typeof whys;

    constructor(kind: keyof typeof whys) {
        super(whys[kind]);
        this.name = 'ShutError';
        this.kind = kind;
    }
}
