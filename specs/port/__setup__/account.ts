import type { KernelSystem } from '@spwn/test/kernel';

// value: the account an emulated case runs as, the same on both systems, and where its folders stand.
export const user = { gid: 20, name: 'neo', uid: 501 };

export function homeOf(system: KernelSystem): string {
    return system === 'darwin' ? '/Users/neo' : '/home/neo';
}
