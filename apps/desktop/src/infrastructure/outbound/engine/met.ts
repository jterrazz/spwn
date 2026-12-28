/**
 * The meetings of one window with its engine: `met` once a watch hears its first word, which says whether it is of
 * another run of the engine than the last, and `heard` for what waits on one.
 */
export type Meetings = {
    readonly heard: (then: (isOther: boolean) => void) => void;
    readonly met: (isOther: boolean) => void;
};

export function meetingsOf(): Meetings {
    const hearing: ((isOther: boolean) => void)[] = [];
    return {
        heard: (then) => {
            hearing.push(then);
        },
        met: (isOther) => {
            for (const then of hearing) {
                then(isOther);
            }
        },
    };
}
