import type { Files } from '../../../system/contract/files.ts';

async function unused(): Promise<never> {
    return await Promise.reject(new Error('the proof did not expect this reach of the door'));
}

// value: a door to files that reaches nothing but what the proof gives it.
export function door(given: Partial<Files>): Files {
    return {
        digest: unused,
        discard: unused,
        erase: unused,
        exchange: unused,
        identity: unused,
        list: unused,
        make: unused,
        move: unused,
        pour: unused,
        private: unused,
        read: unused,
        remove: unused,
        stream: unused,
        folderMode: unused,
        tail: unused,
        tighten: unused,
        under: unused,
        unlink: unused,
        unpack: unused,
        write: unused,
        ...given,
    };
}
