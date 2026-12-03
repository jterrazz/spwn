// value: the lock of the place as its holder marks it: the text it writes in it, or the sentence for why not.
export type Marking = { readonly mark: (text: string) => Promise<string | undefined> };

// invariant: the mark of the lock is the engine's pid on one line, which a second engine refused the lock tells.
export async function marked(lock: Marking, pid: number): Promise<string | undefined> {
    return await lock.mark(`${String(pid)}\n`);
}
