import type { Files } from '../../../../engine/system/contract/files.ts';

// invariant: a file method keeps its original receiver even when a proof replaces another one.
export function boundFiles(files: Files): Files {
    return {
        digest: files.digest.bind(files),
        discard: files.discard.bind(files),
        erase: files.erase.bind(files),
        exchange: files.exchange.bind(files),
        identity: files.identity.bind(files),
        folderMode: files.folderMode.bind(files),
        list: files.list.bind(files),
        make: files.make.bind(files),
        move: files.move.bind(files),
        pour: files.pour.bind(files),
        private: files.private.bind(files),
        read: files.read.bind(files),
        remove: files.remove.bind(files),
        stream: files.stream.bind(files),
        tail: files.tail.bind(files),
        tighten: files.tighten.bind(files),
        under: files.under.bind(files),
        unlink: files.unlink.bind(files),
        unpack: files.unpack.bind(files),
        write: files.write.bind(files),
    };
}

// value: the door of a home as a proof reads it, except that it reads one folder as another folder from its nth read
// on, as a folder swapped between the read before a boot and the hypervisor's own opening of its path reads once the
// run started.
export function swapped(files: Files, folder: string, from: { at: number }): Files {
    let reads = 0;
    return {
        ...boundFiles(files),
        identity: async (asked, name) => {
            const read = await files.identity(asked, name);
            if (name !== folder) {
                return read;
            }
            reads += 1;
            return reads >= from.at ? { ...read, dev: read.dev + 1n } : read;
        },
    };
}
