import { applied, followersOf, restarted, shown, stopped } from './applied.ts';
import type { Built, Command } from './commands.ts';
import { commandOf } from './commands.ts';
import { emptied, forgottenJob, moved, signedOut, turned, unshared } from './eased.ts';
import { deleted, imageDeleted, imageUpdated, rebuilding, unlinked } from './erased.ts';
import type { Answer } from './gateway.ts';
import { heldAwake, letGo, letSleep, madeServer } from './held.ts';
import type { Call } from './model.ts';
import { servedOf, UNSERVED } from './read.ts';
import { gb, serviceName } from './said.ts';
import { levelTarget, levelTitle } from './scope.ts';
import { settingTitle } from './titled.ts';
import { closed, sourced, updated } from './updated.ts';
import { secretOf } from './veiled.ts';
import type { Said, View } from './viewed.ts';
import {
    cancelling,
    checked,
    deviceName,
    drawn,
    guestRule,
    machineName,
    placed,
    plain,
    ruled,
    seatName,
    size,
    switched,
    text,
} from './viewed.ts';

// value: an act as its confirmation says it, with the call that runs once it is confirmed (the call the page
// value: formed, and for an apply the digest of each plan drawn) and the command line that call is.
export type Act = Said & { readonly call: Call; readonly command: Command };

// value: the port every act goes through: it shows the confirmation and answers what the owner said, or none when he
// value: cancelled. The shell provides one that announces; the overlays provide the sheet.
export type Ask = (act: Act) => Promise<Answer | undefined>;

// value: a question opened while what it asks is still read: `signal` ends when the owner leaves it, and `close` takes it
// value: away when there is nothing to ask.
export type Opens = (act: Act) => { readonly close: () => void; readonly signal: AbortSignal };

// value: a level as its confirmation names it: every machine, a machine by its own name, or a device by its name.
function levelName(view: View, level: string, call?: Call): string {
    if (call?.level !== undefined) {
        return levelTitle(call.level, (id) => seatName(view, id));
    }
    if (level === 'all') {
        return 'All machines';
    }
    return seatName(view, level);
}

function started(view: View, id: string): Said {
    const host = deviceName(view, placed(view, id).device?.id ?? id);
    const body = `It boots from its disk and takes ${size(view, id)} of ${host}'s memory. Nothing else changes.`;
    return plain(
        id,
        { body, title: `Start ${machineName(view, id)}?`, verb: 'Start' },
        { sentence: 'It boots from its disk.', ...drawn(view, id, 'on') },
    );
}

const settingName = (view: View, name: string): string =>
    view.extensions?.find((one) => one.id === name)?.name ?? settingTitle(name);

function set(call: Call, view: View): Said {
    const level = call.level === undefined ? text(call, 'for') : levelTarget(call.level);
    if (text(call, 'name') === 'awake' && text(call, 'value') === 'off') {
        return plain(level, {
            body: 'It may sleep when idle; its running machines pause while it sleeps.',
            title: `Stop keeping ${deviceName(view, level)} awake?`,
            verb: 'Stop keeping awake',
        });
    }
    return plain(level, {
        body: `${text(call, 'value')}.`,
        title: `Set ${settingName(view, text(call, 'name'))} for ${levelName(view, level, call)}${text(call, 'with') === 'machines' ? ' and its machines' : ''}?`,
        verb: 'Set',
        ...secretOf(text(call, 'name'), text(call, 'value')),
    });
}

function unset(call: Call, view: View): Said {
    const name = settingName(view, text(call, 'name'));
    const level = call.level === undefined ? text(call, 'for') : levelTarget(call.level);
    return plain(
        level,
        {
            body: 'Each machine below falls back to the level above, or loses the value.',
            title: `Remove ${name} for ${levelName(view, level, call)}${text(call, 'with') === 'machines' ? ' and its machines' : ''}?`,
            verb: 'Remove',
        },
        { danger: true },
    );
}

type Freed = { readonly size: number | undefined; readonly text: string };

// value: what a free deletes, as the call names it: the image with its served size, then each disk a deleted machine
// value: left on the device, or one line that names none while the leftovers are unserved.
function freeing(call: Call, view: View, device: string): readonly Freed[] {
    const image = text(call, 'image');
    const images: readonly Freed[] =
        image === ''
            ? []
            : [
                  {
                      size: servedOf(
                          view.images?.find((one) => one.name === image)?.size ?? UNSERVED,
                      ),
                      text: `${image}, a system image`,
                  },
              ];
    if (text(call, 'leftovers') !== 'yes') {
        return images;
    }
    const left = servedOf(view.leftovers ?? UNSERVED);
    const disks: readonly Freed[] =
        left === undefined
            ? [{ size: undefined, text: 'The disks deleted machines left' }]
            : left
                  .filter((one) => one.device === device)
                  .map((one) => ({
                      size: servedOf(one.size),
                      text: `The disk left by ${one.machine}`,
                  }));
    return [...images, ...disks];
}

// invariant: a free says its total only when every size it adds is served, and an unserved size is drawn as a dash.
function freed(call: Call, view: View): Said {
    const device = text(call, 'device');
    const items = freeing(call, view, device);
    const sizes = items.map((one) => one.size);
    const total =
        sizes.length > 0 && sizes.every((one): one is number => one !== undefined)
            ? gb(sizes.reduce((sum, one) => sum + one, 0))
            : undefined;
    const amount = total ?? 'space';
    return plain(
        device,
        {
            body: 'These are deleted. No machine uses them.',
            title: `Free ${amount} on ${deviceName(view, device)}?`,
            verb: `Free ${amount}`,
        },
        {
            consequences: items.map((one) => ({
                text: `${one.text} · ${one.size === undefined ? '—' : gb(one.size)}`,
            })),
            danger: true,
        },
    );
}

// value: a confirmation said in its title, its verb and its body.
function simple(target: string, [title, verb, body]: readonly [string, string, string]): Said {
    return plain(target, { body, title, verb });
}

// value: the place an act is on, once its name was said: this Mac, or a machine of it.
const thatOf = (view: View, id: string): string =>
    placed(view, id).device?.id === id ? 'this Mac' : 'that machine';

// value: each act's words, as the demo's confirmations say them.
const SAID: Readonly<Record<string, (call: Call, view: View) => Said>> = {
    'accounts.sign-in': (call, view) =>
        simple(text(call, 'on'), [
            `Sign ${seatName(view, text(call, 'on'))} in to ${serviceName(text(call, 'account'), call.windowService)}?`,
            'Sign in',
            `${serviceName(text(call, 'account'), call.windowService)}'s own sign-in starts on ${seatName(view, text(call, 'on'))}, for ${thatOf(view, text(call, 'on'))} only. Spwn shows the page to open, and its code if it has one.`,
        ]),
    'accounts.sign-out': signedOut,
    'automations.remove': forgottenJob,
    'awake.keep': heldAwake,
    'awake.off': letSleep,
    'checks.run': checked,
    'devices.forget': (call, view) => unlinked(view, text(call, 'device'), call.windowDevice),
    'devices.link': (call) =>
        simple(text(call, 'name'), [
            `Link ${text(call, 'name')}?`,
            'Link',
            `Spwn connects over SSH to ${call.windowHost ?? 'device-target in preferences.yaml'} and remembers it here only if it answers. It lets no device into either Mac.`,
        ]),
    'devices.reach': (call, view) => ({
        ...simple(call.windowDevice ?? text(call, 'device'), [
            `Try ${deviceName(view, call.windowDevice ?? text(call, 'device'))} again?`,
            'Try again',
            'Spwn calls it over SSH once more. Nothing on it changes.',
        ]),
        asks: false,
    }),
    'extensions.off': (call, view) => turned(call, view, 'off'),
    'extensions.on': (call, view) => turned(call, view, 'on'),
    'extensions.unset': (call, view) => turned(call, view, 'unset'),
    'images.delete': (call, view) => imageDeleted(call, view),
    'images.update': (call, view) => imageUpdated(call, view),
    'machinefile.apply': applied,
    'machines.delete': (call, view) => deleted(view, text(call, 'name'), call.shown),
    'machines.edit': (call, view) =>
        simple(text(call, 'machine'), [
            `Rename ${seatName(view, text(call, 'machine'))} to ${text(call, 'name')}?`,
            'Rename',
            `Only its name changes. SSH and file paths keep ${text(call, 'machine')}.`,
        ]),
    'machines.keep': (call, view) =>
        simple(text(call, 'machine'), [
            `Keep ${seatName(view, text(call, 'machine'))} past tonight?`,
            'Keep it',
            'Nightly upkeep will not delete it; it becomes Kept. The rule stays on for every other bench.',
        ]),
    'machines.rebuild': (call) => rebuilding(text(call, 'machine')),
    'machines.restart': (call, view) => restarted(view, text(call, 'name')),
    'machines.start': (call, view) => started(view, text(call, 'name')),
    'machines.stop': stopped,
    'plugins.update': updated,
    'ports.unshare': unshared,
    'rules.choose': guestRule,
    'operations.cancel': cancelling,
    'rules.disable': (call, view) => ruled(call, view, false),
    'rules.enable': (call, view) => ruled(call, view, true),
    'servers.disable': letGo,
    'servers.enable': madeServer,
    'settings.refresh': (call, view) =>
        simple(text(call, 'machine'), [
            `Refresh ${text(call, 'name')} on ${seatName(view, text(call, 'machine'))}?`,
            'Refresh',
            'Apply the pending setting now.',
        ]),
    'settings.set': set,
    'settings.unset': unset,
    'sources.remove': closed,
    'sources.update': sourced,
    'storage.free': (call, view) =>
        text(call, 'image') === '' && text(call, 'leftovers') !== 'yes'
            ? emptied(call, view)
            : freed(call, view),
    'storage.move': moved,
    'upkeep.set': (call) =>
        simple('upkeep', [
            `Run Nightly upkeep at ${text(call, 'at')}?`,
            'Change',
            `Nightly upkeep runs at ${text(call, 'at')}.`,
        ]),
};

// value: the acts the table above words, each said from its call and the fleet alone.
export const WORDED: readonly string[] = Object.keys(SAID);

function titleOf(word: string, key: string | undefined, target: string): string {
    if (key === 'on') {
        return `${word} on ${target}?`;
    }
    return target === '' ? `${word}?` : `${word} ${target}?`;
}

// value: an act no table names: its verb from its call, its target the input that names one.
function named(call: Call): Said {
    const verb = call.name.split('.').at(-1) ?? call.name;
    const word = `${verb.charAt(0).toUpperCase()}${verb.slice(1).replaceAll('-', ' ')}`;
    const key = ['name', 'machine', 'device', 'on'].find((one) => text(call, one) !== '');
    const target = key === undefined ? '' : text(call, key);
    return simple(target, [titleOf(word, key, target), word, '']);
}

// value: the call a line is formed from: an apply of a Machinefile of the Library names the machines that follow it,
// value: read in the fleet, so its line says where it runs. A machine to delete is named as its question names it.
function lined(call: Call, view: View): Call {
    if (call.name === 'machines.delete') {
        const name = call.shown?.name ?? machineName(view, text(call, 'name'));
        return { ...call, inputs: { ...call.inputs, name } };
    }
    const file = text(call, 'machinefile');
    if (call.name !== 'machinefile.apply' || file === '' || call.inputs.machines !== undefined) {
        return call;
    }
    return { inputs: { ...call.inputs, machines: followersOf(view, file) }, name: call.name };
}

// invariant: every act is said from its call and the fleet last read, how long it usually takes only as the source
// says it, and its command line is formed by commandOf alone; a call the source does not carry, or not in the form it
// is given, keeps its words and draws its button closed. A call that meets a need read on this Mac is said in the
// words of the act it is, and its line is the one that fixes that need. What runs on the owner's answer is the act's
// call, never the call the page formed: it alone names the plans the confirmation drew.
export function actOf(formed: Call, view: View, built: Built): Act {
    const original = shown(formed, view);
    const call = switched(original, view);
    const said = SAID[call.name]?.(original, view) ?? named(call);
    const usual = view.usual === undefined ? undefined : servedOf(view.usual(call));
    return {
        ...said,
        ...(usual === undefined ? {} : { usual }),
        call,
        command: commandOf(lined(call, view), (name) => built(name, call)),
    };
}
