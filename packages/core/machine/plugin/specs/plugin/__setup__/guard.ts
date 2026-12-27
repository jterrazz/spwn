import { basename } from 'node:path';

// value: the guard of the proofs, judging as `packages/core/engine/system`'s does, which only the core is handed.
export function escalates(program: string): boolean {
    return ['sudo', 'doas', 'pkexec', 'su', 'osascript'].includes(basename(program));
}
