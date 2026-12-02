// value: a folder of data its caller read and handed in, since the emulator reads no file of the repository: the path a
// refusal names it by, from the root of the repository, and each of its files by its path inside it.

export interface Folder {
    readonly files: Readonly<Record<string, string>>;
    readonly path: string;
}
