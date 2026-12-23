import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { noSystem, silent, unfit, unknown } from './modes.ts';

export const noPermission = new Mode({
    code: 'plugins.no-permission',
    repair: 'run `spwn plugins show` on the plugin to read what it needs',
    type: refused,
    when: 'the plugin needs no such permission on that machine: only an app of a Mac does, and only what its plugin names',
});

export const placeUnopened = new Mode({
    code: 'plugins.place-unopened',
    repair: 'at the screen of that Mac, open System Settings and do what is said above',
    type: failed,
    when: 'System Settings did not open on that Mac',
});

// value: the permission whose place was opened, and what is left to do there and after, each a sentence.
export type Allowed = {
    readonly machine: string;
    readonly plugin: string;
    readonly permission: string;
    readonly says: readonly string[];
};

const allowed = wire.document('PluginAllowed', {
    machine: wire.text(),
    plugin: wire.text(),
    permission: wire.text(),
    says: wire.list(wire.text()),
});

export const allowInput = {
    plugin: { help: 'a Library name', how: 'argument' },
    permission: {
        help: 'the one to open, by the name its plugin gives it; the first it needs otherwise',
        how: 'flag',
    },
} as const;

export type AllowInput = InputOf<typeof allowInput>;

// invariant: it opens a place and gives nothing: macOS lets only a person allow an app.
export const allow: Reads<typeof allowInput, Allowed> = {
    answers: allowed,
    errors: [unknown, unfit, noSystem, silent, noPermission, placeUnopened],
    example: 'plugins allow @spwn/jump-desktop-connect',
    inputs: allowInput,
    mark: 'reads',
    name: 'plugins.allow',
    summary:
        "Open System Settings of a Mac where its owner allows what a plugin's app needs, and say what to turn on.",
};
