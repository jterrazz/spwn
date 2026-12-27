import { unlessEnded } from '../../../../../kernel/confirmation/racing.ts';

// value: one connection the agent is served over, as the engine takes it: its bytes read, nothing once it ended, and
// bytes written in order. Whoever handed it closes it once the agent has answered.
export type Bytes = {
    readonly read: () => Promise<Uint8Array | undefined>;
    readonly write: (bytes: Uint8Array) => void;
};

// value: the next bytes of a connection, or nothing once it ended, failed, or the context ended first.
export async function next(connection: Bytes, ended: AbortSignal): Promise<Uint8Array | undefined> {
    try {
        return await unlessEnded(ended, connection.read());
    } catch {
        return undefined;
    }
}
