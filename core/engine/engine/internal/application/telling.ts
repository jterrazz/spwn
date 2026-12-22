// value: what the engine is told of each act that ended: how long it ran and what it ended on, which judges the notices
// to send; and that its line may be missing from the journal, which becomes a need of this Mac.
export type Telling = {
    readonly ended: (name: string, took: number, error: unknown) => void;
    readonly unwritten: (name: string, done: boolean) => void;
};

export function telling(
    notices: Pick<Telling, 'ended'> & { readonly again: () => void },
    needs: Pick<Telling, 'unwritten'>,
): Telling {
    return {
        ended: notices.ended,
        unwritten: (name, done) => {
            needs.unwritten(name, done);
            notices.again();
        },
    };
}
