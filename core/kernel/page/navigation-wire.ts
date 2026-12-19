import { wire } from '../schema/schema.ts';
import { buttonWire, flag, quantityWire, said, stampWire, text, whole } from './parts.ts';
import { documentWire } from './wire.ts';

const note = wire.vocabulary('Note', { amount: quantityWire, urgent: flag });

const entry = wire.vocabulary('Entry', {
    label: text,
    mark: text,
    nested: flag,
    note: wire.sometimes(note),
    page: text,
});

const entries = wire.list(entry);

const unreadWhy = wire.vocabulary('Unread', { remedy: wire.sometimes(buttonWire), why: said });

const group = wire.vocabulary('Group', {
    entries,
    title: said,
    unread: wire.sometimes(unreadWhy),
});

const groups = wire.list(group);

const back = wire.vocabulary('Back', { label: text, page: text });

const place = wire.vocabulary('Place', {
    back,
    badge: wire.sometimes(stampWire),
    entry,
    groups,
});

const inbox = wire.vocabulary('Inbox', { needs: entries, waits: entries });

const waiting = wire.vocabulary('Waiting', { inbox: whole, settings: whole });

// value: the navigation as the wire carries it: the tree of each of the three spaces, the inbox, the places, and what
// waits outside them.
export const navigationWire = wire.vocabulary('Navigation', {
    agent: groups,
    inbox: wire.sometimes(inbox),
    machine: groups,
    os: groups,
    places: wire.sometimes(wire.list(place)),
    waiting: wire.sometimes(waiting),
});

const line = wire.vocabulary('Line', { says: text, state: wire.sometimes(stampWire) });

// value: a page a part gave, as the list of pages names it.
export const listedWire = wire.vocabulary('Listed', {
    page: text,
    reading: wire.sometimes(line),
    title: text,
});

const absent = wire.vocabulary('Absent', {});

const loading = wire.vocabulary('Loading', {});

const answered = wire.vocabulary('Answered', { at: said, document: documentWire, kept: flag });

const unanswered = wire.vocabulary('Unanswered', {
    after: whole,
    document: wire.sometimes(documentWire),
    remedy: wire.sometimes(buttonWire),
});

const refusal = wire.vocabulary('Refusal', {
    marked: said,
    remedy: wire.sometimes(buttonWire),
    why: said,
});

// value: the read of a page as the wire carries it, one state among five.
export const readWire = wire.variants('state', {
    absent,
    loading,
    read: answered,
    unanswered,
    unread: refusal,
});
