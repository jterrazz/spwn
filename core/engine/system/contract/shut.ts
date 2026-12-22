// value: why a file or a folder of its own user is not opened to them: its mode takes the right from them.
export class ShutError extends Error {
    readonly kind: 'file' | 'folder';

    constructor(kind: 'file' | 'folder') {
        super(kind === 'file' ? 'its user may not read it' : 'its user may not write in it');
        this.name = 'ShutError';
        this.kind = kind;
    }
}
