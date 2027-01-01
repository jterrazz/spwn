import { provedBy } from './hypervisor.ts';

// invariant: a file system gives numbers again, so the live identity must hold its sixth part, the instant of the disk.
export function sameDisk(kept: string, live: string): boolean {
    return live.split('/').length === 6 && provedBy(kept, live) === 'same';
}
