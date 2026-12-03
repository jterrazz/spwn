import type { Ran, Share, Size, System } from '../../../contract/hypervisor.ts';

// value: one guest of the fake: whether it runs, where, its system and its size.
export type Held = { onto: string; running: boolean; size: Size; system: System };

// value: the host key every guest of the fake prints, as a guest's sshd made it at its first boot, unless a proof tells
// `/bin/cat` to answer otherwise.
export const hostKey =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';

// value: what a running guest answers a command in place of the fake's own answers: its name and the command's words.
export type Inside = (name: string, command: readonly string[]) => Promise<Ran>;

export function moved<Value>(held: Map<string, Value>, from: string, to: string): void {
    const kept = held.get(from);
    held.delete(from);
    if (kept !== undefined) {
        held.set(to, kept);
    }
}

export function sized(disk: number): Size {
    return { cpus: 0, disk, memory: 0 };
}

// value: the shares of a boot as the fake says them: ` share <folder> <tag>`, then ` ro` when the guest only reads it.
export function shared(shares: readonly Share[]): string {
    return shares
        .map((share) => ` share ${share.folder} ${share.tag}${share.readOnly ? ' ro' : ''}`)
        .join('');
}
