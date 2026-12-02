// value: a folder of data its caller read and handed in, since the emulator reads no file of the repository: the path a
// refusal names it by, from the root of the repository, and each of its files by its path inside it.

export interface Folder {
    readonly files: Readonly<Record<string, string>>;
    readonly path: string;
}

const sealed = new WeakSet<Folder>();

// invariant: a folder a machine is held to is sealed: made by a loader of the package, frozen, and known to this module
// alone, so a copy, a spread, `Object.assign` or a literal of the same files is not it and is refused.

export function seal(files: Readonly<Record<string, string>>, path: string): Folder {
    const made: Folder = Object.freeze({ files: Object.freeze({ ...files }), path });
    sealed.add(made);
    return made;
}

export function isSealed(folder: Folder): boolean {
    return sealed.has(folder);
}
