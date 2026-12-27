import type { Extension } from '@spwn/core/extension';
import { accounts } from '@spwn/extensions/accounts';
import { needsTerminal, signIn } from '@spwn/extensions/accounts/contract/signins';
import { activity } from '@spwn/extensions/activity';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';

// invariant: this file is the only place of the program that names an extension. An extension is in the program when
// its line is here, and gone when its folder and its line are; the order is the one the program shows them in.
export const extensions: readonly Extension[] = [
    accounts(),
    activity(),
    awake(),
    automations(),
    ports(),
    servers(),
    storage(),
];

// value: the refusals a person being at the terminal answers: the switch of the call that says one is there, and the
// refusal as its extension declares it.
export const standing = [{ call: signIn.name, input: 'attended', refused: needsTerminal }] as const;

// invariant: the jobs that run while their extension is off or its switch cannot be read, `<extension>.<job>`. Each
// begins nothing and only lets a hold go; the program grants it here, and no extension can take it for itself.
export const releasing: readonly string[] = ['awake.guard'];
