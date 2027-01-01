import type { Acts, InputOf } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { noSystem, silent, unfit, unknown } from './modes.ts';

export const noPermission = new Mode({
    code: 'plugins.no-permission',
    repair: 'run `spwn plugins show` on the plugin to read what it needs',
    type: refused,
    when: 'the plugin needs no such permission on that machine: only an app of a Mac does, and only what its plugin names',
});

// value: the permission asked, whether its place was opened, and what is left to a person, each a sentence.
export type Allowed = {
    readonly machine: string;
    readonly plugin: string;
    readonly permission: string;
    readonly opened: boolean;
    readonly says: readonly string[];
};

const allowed = wire.document('PluginAllowed', {
    machine: wire.text(),
    plugin: wire.text(),
    permission: wire.text(),
    opened: wire.bool(),
    says: wire.list(wire.text()),
});

// value: whether a person is there to look at the screen; the command line alone says so, for one who sits at it.
export const attended = {
    help: 'a person is at this terminal, which the command line says by itself; System Settings opens for them alone',
    how: 'switch',
} as const;

export const allowInput = {
    plugin: { help: 'a Library name', how: 'argument' },
    permission: {
        help: 'the one to open, by the name its plugin gives it; the first it needs otherwise',
        how: 'flag',
    },
    attended,
} as const;

export type AllowInput = InputOf<typeof allowInput>;

// invariant: it opens a place, on the Mac Spwn runs on and for a person there alone, and gives nothing: macOS lets only
// a person allow an app.
export const allow: Acts<typeof allowInput, Allowed> = {
    answers: allowed,
    errors: [unknown, unfit, noSystem, silent, noPermission],
    example: 'plugins allow @spwn/jump-desktop-connect',
    inputs: allowInput,
    mark: 'acts',
    name: 'plugins.allow',
    scope: 'never',
    summary:
        "Say what to turn on in System Settings for a plugin's app, and open the place for a person at this Mac.",
};
