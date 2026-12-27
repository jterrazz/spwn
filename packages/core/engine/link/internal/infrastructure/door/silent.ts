// value: a far end that stopped answering: the machine is gone, frozen or out of reach, and its connection was ended.
export class SilentError extends Error {
    override readonly name = 'SilentError';

    constructor(far: string, waited: number) {
        super(
            `${far} stopped answering: it said nothing for ${String(Math.round(waited / 1000))} seconds, not even to the sign of life ssh asks, so its connection was ended`,
        );
    }
}
