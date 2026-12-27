import { useCallback, useState } from 'react';

import type { Offer } from '../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { list } from '../../../../application/fleet/viewed.ts';

// value: what is known of a result: the act it is of, whether it failed, and the act of the window that leads on from it.
type Next = {
    readonly call?: Call;
    readonly failed?: boolean;
    readonly offer?: Offer | undefined;
};
export type Report = (said: string, next?: Next) => void;
// value: what a sheet left meanwhile became, said beside the page: a refusal unless it is told it passed.
export type Failing = (said: string, failed?: boolean) => void;
// value: `count` tells one result from the next, though both say the same.
export type Told = Next & { readonly count: number; readonly said: string };

// value: the inputs of a call that name what it is on.
const PLACES = ['for', 'machine', 'machines', 'name', 'names', 'on'];

// value: a setting and an automation are named too, by an input that names no machine.
const placesOf = (call: Call): readonly string[] =>
    PLACES.filter((key) => key !== 'name' || call.name.startsWith('machines.')).flatMap((key) =>
        list(call, key),
    );

const keyOf = (call: Call): string =>
    JSON.stringify([call.name, placesOf(call).toSorted(), call.inputs.name ?? '']);

// value: whether two calls ask one act: of one name, on the same places, about the same thing.
function isSame(one: Call | undefined, other: Call): boolean {
    return one !== undefined && keyOf(one) === keyOf(other);
}

const isOn = (told: Told, call: Call): boolean => {
    const on = placesOf(call);
    return told.call !== undefined && placesOf(told.call).some((one) => on.includes(one));
};

// invariant: a refusal stays until it is dismissed, its way out is taken, or the same act answers anew; a success leaves
// invariant: by itself, with the next result, or once another act begins on its machine.
export function useTold() {
    const [{ all }, setTold] = useState<{ all: readonly Told[]; count: number }>({
        all: [],
        count: 0,
    });
    const keep = useCallback((stays: (one: Told) => boolean) => {
        setTold((now) =>
            now.all.every(stays) ? now : { all: now.all.filter(stays), count: now.count },
        );
    }, []);
    const show = useCallback<Report>((said, next) => {
        setTold(({ all: before, count }) => {
            const { call } = next ?? {};
            const kept = before.filter(
                (one) =>
                    one.failed === true &&
                    one.said !== said &&
                    (call === undefined || !isSame(one.call, call)),
            );
            return { all: [{ ...next, count: count + 1, said }, ...kept], count: count + 1 };
        });
    }, []);
    const begun = useCallback(
        (call: Call) => {
            keep((one) =>
                one.failed === true ? !isSame(one.offer?.call, call) : !isOn(one, call),
            );
        },
        [keep],
    );
    const withdraw = useCallback(
        (which: number | string) => {
            keep((one) => one.count !== which && one.said !== which);
        },
        [keep],
    );
    const report = useCallback<Failing>(
        (said, failed = true) => {
            show(said, { failed });
        },
        [show],
    );
    return { all, begun, report, show, withdraw };
}
