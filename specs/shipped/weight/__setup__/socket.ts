import { connect } from 'node:net';

import type {
    Timer,
    Transport,
} from '../../../../app/desktop/src/infrastructure/outbound/engine/watched.ts';
import type { Place } from '../../../../app/engine/specs/whole/__setup__/homes.ts';

// value: the clock the app's own reads of the engine run on, outside the app.
export const timer: Timer = {
    after: (ms, then) => {
        const wait = setTimeout(then, ms);
        return () => {
            clearTimeout(wait);
        };
    },
};

// value: the app's way to the engine, on the socket itself: each call it makes is written down.
export function socketOf(place: Place, calls: string[]): Transport {
    return (callName, input, heard) => {
        calls.push(callName);
        const socket = connect(place.socket);
        let pending = '';
        let closed = false;
        socket.setEncoding('utf8');
        socket.on('data', (text: string) => {
            const lines = (pending + text).split('\n');
            pending = lines.pop() ?? '';
            for (const line of lines) {
                if (!closed) {
                    heard({ kind: 'line', line });
                }
            }
        });
        socket.on('close', () => {
            if (!closed) {
                heard({ kind: 'ended' });
            }
        });
        socket.write(`${JSON.stringify({ call: callName, input })}\n`);
        return () => {
            closed = true;
            socket.destroy();
        };
    };
}
