import { undoneOf } from '../../../../../kernel/call/undone.ts';
import type { Limit, Mac } from './mac.ts';
import { must, newMac } from './mac.ts';

export const secret = 'deploy-token';
export const grant = { secret, to: 'build' };
export const revoke = { from: 'build', secret };

export async function kept(limit?: Limit): Promise<Mac> {
    const mac = newMac(undefined, limit);
    await must(mac, 'vault.add', { name: secret });
    return mac;
}

export async function granted(limit?: Limit): Promise<Mac> {
    const mac = await kept(limit);
    await must(mac, 'vault.grant', grant);
    return mac;
}

export function holds(mac: Mac): Uint8Array | undefined {
    return mac.guests.holds.get(`build/${secret}`);
}

// value: the machines an answer of a call says it left, as the command that ends 1 reads them.
export function leftOf(mac: Mac, name: string, answer: unknown): string {
    const meta = mac.vault.calls.find((one) => one.meta().name === name)?.meta();
    return undoneOf(meta?.undone, answer)?.message ?? '';
}
