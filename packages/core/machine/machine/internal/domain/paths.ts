import { joined } from './mac.ts';

// value: a path made clean as Go's `path.Clean` makes it: `.` for nothing at all.
export function clean(path: string): string {
    return path === '' ? '.' : joined(path);
}

export function isAbsolute(path: string): boolean {
    return path.startsWith('/');
}

// value: the last word of a path as Go's `path.Base` reads it: its slashes at the end dropped first, `.` for nothing
// and `/` for the root.
export function base(path: string): string {
    if (path === '') {
        return '.';
    }
    const trimmed = path.replace(/\/+$/u, '');
    if (trimmed === '') {
        return '/';
    }
    return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

// value: the folder of a path as Go's `path.Dir` reads it: all but its last word, made clean.
export function folderOf(path: string): string {
    return clean(path.slice(0, path.lastIndexOf('/') + 1));
}
