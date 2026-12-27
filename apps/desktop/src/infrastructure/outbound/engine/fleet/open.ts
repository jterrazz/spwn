import type { Opened } from '../../../../application/fleet/exposed.ts';
import { numberOf, textOf } from './asked.ts';

// value: what opened a port from outside Spwn, by the word ports.list says (packages/extensions/machines/ports/contract/ports.ts,
// value: `routes`).
const ROUTES: Readonly<Record<string, string>> = {
    'cloudflare-tunnel': 'Cloudflare Tunnel',
    lan: 'its network',
    'tailscale-funnel': 'Tailscale Funnel',
};

// invariant: a way this window does not know is said by its own word, and as open to anyone: never less than it may be.
export function openedOf(value: unknown): Opened | undefined {
    const [port, via, url] = [
        numberOf(value, 'port'),
        textOf(value, 'via') ?? '',
        textOf(value, 'url') ?? '',
    ];
    return port === undefined
        ? undefined
        : { by: ROUTES[via] ?? via, port, ...(url === '' ? {} : { url }), wide: via !== 'lan' };
}
