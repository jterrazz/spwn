import type { Tone } from '@spwn/components/graphite';

import type { Account, Awake, Network } from '../../../../../application/fleet/exposed.ts';
import type {
    Call,
    Extension,
    Need,
    Operation,
    Series,
} from '../../../../../application/fleet/model.ts';
import type { StateWord } from '../../../../../application/fleet/rules.ts';
import type { Seat } from '../../pages/machine/machine.ts';
import type { Bar, Strain } from '../../parts/activity.ts';
import type { Sum } from '../../parts/given.ts';

export type Segment = {
    readonly colour: string;
    readonly name: string;
    readonly size: number;
    readonly width: number;
};

// value: what a widget draws: a figure (unmeasured when `figure` is none) with its unit, one line, a spark, a bar and
// value: a verb; the room of a device on its share bar; or a state said by its dot.
export type Body =
    | {
          readonly act?: { readonly call: Call; readonly label: string };
          readonly bar?: { readonly warn: boolean; readonly width: number };
          readonly figure?: string;
          readonly kind: 'figure';
          readonly line?: string;
          readonly spark?: readonly Bar[];
          readonly strain?: Strain;
          readonly unit?: string;
          // value: a load no full machine is known for, drawn with no line of one.
          readonly unscaled?: true;
          readonly verdict?: boolean;
      }
    | {
          readonly kept?: { readonly size: number; readonly width: number };
          readonly kind: 'room';
          readonly over?: true;
          readonly segments: readonly Segment[];
          // value: none while the memory of a machine that runs is not read: what is known is drawn, and no sum said.
          readonly sum?: Sum;
      }
    // value: its first read has not come: the card holds the room of its figure.
    | { readonly kind: 'held' }
    | { readonly kind: 'said'; readonly line: string; readonly text: string; readonly tone: Tone };

// value: a body with nothing known: its card is its title and a dash on one line, never an empty card.
export const isUnknown = (body: Body): boolean =>
    body.kind === 'figure' && (body.figure ?? body.line ?? body.spark ?? body.bar) === undefined;

// value: what the widgets of a place are drawn from: the place and its state, the extensions, the
// value: needs, the operations, its usage series as served, the date of each answer no longer fresh, and the clock.
export type Around = {
    readonly accounts?: readonly Account[] | undefined;
    readonly aged?: Readonly<Record<string, string | undefined>>;
    readonly awake?: Awake | undefined;
    readonly network?: Network | undefined;
    readonly cpu: Series | undefined;
    readonly extensions: readonly Extension[];
    readonly memory: Series | undefined;
    readonly needs: readonly Need[];
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly seat: Seat;
    readonly state: StateWord;
    // value: the widgets whose first read has not come.
    readonly waiting?: ReadonlySet<string>;
};
