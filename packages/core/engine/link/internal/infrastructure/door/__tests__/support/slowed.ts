import { Client } from 'ssh2';
import type { Dialer, Protocol } from 'ssh2';

// value: what `act` tells, each link it opens asking for packets of no byte.
export async function hostile<T>(act: () => Promise<T>): Promise<T> {
    const { channel: real } = Client.prototype;
    Client.prototype.channel = function channel(...asked: Parameters<Dialer['channel']>) {
        const { _protocol: protocol } = this;
        const open = protocol?.channelOpen.bind(protocol);
        const empty: Protocol['channelOpen'] = (type, id, room) => {
            open?.(type, id, room, 0);
        };
        Object.assign(protocol ?? {}, { channelOpen: empty });
        return real.apply(this, asked);
    };
    try {
        return await act();
    } finally {
        Client.prototype.channel = real;
    }
}
