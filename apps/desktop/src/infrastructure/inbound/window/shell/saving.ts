import { useEffect, useRef, useState } from 'react';

import type { Folder } from '../../../../application/fleet/gateway.ts';
import { calledIn, makingOf } from '../../../../application/fleet/making.ts';
import type { NewFile, Previewed } from '../../../../application/fleet/making.ts';
import { usePage } from './context.tsx';

export type Place = Pick<Folder, 'name' | 'own' | 'path'>;

// value: where a saving stands: read, shown, or being written. `moved` says that something changed since it was shown.
export type Step =
    | {
          readonly answer: Previewed;
          readonly file: NewFile;
          readonly kind: 'shown' | 'writing';
          readonly moved: boolean;
      }
    | { readonly kind: 'reading'; readonly moved: boolean }
    | { readonly kind: 'unnamed'; readonly said: string };

// value: how long a name rests before it is asked about, so a word being typed is asked about once.
const REST = 250;

// value: the names the engine takes for a file.
const NAMED = /^[a-z0-9][a-z0-9.-]{0,62}$/u;

const wrong = (name: string): string | undefined =>
    name === ''
        ? 'Give this file a name.'
        : NAMED.test(name)
          ? undefined
          : 'Use lowercase letters, digits, dots and dashes, and start with a letter or a digit.';

type Given = {
    readonly made: () => void;
    readonly name: string;
    readonly own: Place;
    readonly text: string;
};

// value: one question: this name in this folder, `moved` when it is asked again because something changed.
type Asked = {
    readonly moved: boolean;
    readonly name: string;
    readonly place: Place;
    readonly wait: number;
};

function useForetelling({ name: first, own, text }: Given) {
    const { begin, fleet } = usePage();
    const { making } = fleet;
    const [asked, ask] = useState<Asked>({ moved: false, name: first, place: own, wait: 0 });
    const [held, hold] = useState<{ readonly asked: Asked; readonly step: Step }>();
    // value: the question now asked, so an answer that comes after another was asked is let go.
    const live = useRef<Asked>(undefined);
    useEffect(() => {
        live.current = asked;
        const file = { name: calledIn(asked.place, asked.name), text };
        const rest = setTimeout(() => {
            if (making === undefined || wrong(asked.name) !== undefined) {
                return;
            }
            begin(async () => {
                const answer = await making.foretell(file);
                if (live.current === asked) {
                    hold({ asked, step: { answer, file, kind: 'shown', moved: asked.moved } });
                }
            });
        }, asked.wait);
        return () => {
            clearTimeout(rest);
            live.current = undefined;
        };
    }, [asked, begin, making, text]);
    const said = wrong(asked.name);
    const step: Step =
        said === undefined
            ? held?.asked === asked
                ? held.step
                : { kind: 'reading', moved: asked.moved }
            : { kind: 'unnamed', said };
    return { ask, asked, hold, live, step };
}

/** A draft on its way to a folder: where it goes, what it would be there, and the one act that writes it. */
export function useSaving(given: Given) {
    const { announce, begin, fleet, open } = usePage();
    const { ask, asked, hold, live, step } = useForetelling(given);
    const { name, place } = asked;
    function write() {
        if (step.kind !== 'shown' || step.answer.kind !== 'foretold') {
            return;
        }
        const call = makingOf(step.file, step.answer.mark);
        hold({ asked, step: { ...step, kind: 'writing' } });
        begin(async () => {
            const ran = await fleet.run(call, { kind: 'yes' });
            const left = live.current !== asked;
            // invariant: a writing its person stopped looking at still says how it ended, refused or not.
            if (left || ran.kind !== 'refused') {
                announce(ran.said);
            }
            if (ran.kind !== 'refused') {
                given.made();
            }
            if (left) {
                return;
            }
            if (ran.kind !== 'refused') {
                open({ id: `@${place.name}/${name}`, page: 'machinefile' });
            } else if (ran.stale === true) {
                ask({ ...asked, moved: true, wait: 0 });
            } else {
                hold({ asked, step: { ...step, answer: ran } });
            }
        });
    }
    return {
        name,
        place,
        rename: (value: string) => {
            ask({ moved: false, name: value, place, wait: REST });
        },
        step,
        to: (where: Place) => {
            ask({ moved: false, name, place: where, wait: 0 });
        },
        write,
    };
}
