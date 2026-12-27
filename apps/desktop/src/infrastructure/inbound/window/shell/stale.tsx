import type { ReactElement } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { Worded } from '../parts/worded.tsx';

const pendingOf = (read: Read<unknown>): Pending | undefined =>
    read.kind === 'read' ? read.refresh : read;

const ended = (said: string): string => said.replace(/\.$/u, '');

const CUT = 'no engine answers';
const CUT_SAID = 'Engine not answering';

// value: whether this device is read, and the list of the others is not.
export function othersUnread(read: Read<unknown>): boolean {
    return (
        read.kind === 'read' &&
        read.refresh?.kind === 'unread' &&
        read.refresh.call === 'devices.list'
    );
}

// value: the word of the button that reads again: beside an act still running it names the read it repeats.
export function againOf(acting: string | undefined): string {
    return acting === undefined ? 'Try again' : 'Read again';
}

// invariant: a cut stays said while it is read again, until a true list is there, so colours never flash back.
export function cutOf(read: Read<unknown> | undefined, before: boolean): boolean {
    if (read?.kind !== 'read') {
        return false;
    }
    return (read.refresh?.kind === 'unread' && !othersUnread(read)) || (before && read.kept);
}

// value: what an old list says of itself: how old it is where it is drawn, and why it is not read again.
export function agedWords(read: Read<unknown>, now: number, isDrawn: boolean): readonly string[] {
    if (read.kind !== 'read') {
        return [];
    }
    const state = read.refresh;
    const dated = isDrawn ? [`as of ${stamp(read.at, now)}`] : [];
    if (state?.kind === 'unread' && othersUnread(read)) {
        const said = `Your other devices could not be read: ${ended(state.said)}`;
        return read.kept ? [...dated, said] : [said];
    }
    const slow = state?.retry === undefined ? [] : ['taking longer than usual'];
    const why =
        state?.kind === 'unread' ? [state.said === CUT ? CUT_SAID : ended(state.said)] : slow;
    return [...dated, ...why];
}

/** What a list that never came says above the page, and the button that asks for it again. */
export function Stale({
    again,
    read,
    retry,
}: {
    readonly again: string;
    readonly read: Read<unknown>;
    readonly retry: (() => void) | undefined;
}): ReactElement {
    const state = pendingOf(read);
    const why = state?.kind === 'unread' ? ended(state.said) : 'no answer';
    const said = why === CUT ? CUT_SAID : `The machines could not be read: ${why}`;
    return (
        <>
            <span role="status">
                <Worded said={`${said}.`} />
            </span>
            {retry === undefined ? null : (
                <button className="btn sm" onClick={retry} type="button">
                    {again}
                </button>
            )}
        </>
    );
}
