import { applied, followersOf, shown, stopped } from './applied.ts';
import type { Built, Command } from './commands.ts';
import { commandOf } from './commands.ts';
import { deleted, rebuilding, unlinked } from './erased.ts';
import type { Answer } from './gateway.ts';
import type { Call } from './model.ts';
import { servedOf, UNSERVED } from './read.ts';
import { gb } from './said.ts';
import { levelTarget, levelTitle } from './scope.ts';
import type { Said, View } from './viewed.ts';
import { deviceName, drawn, placed, plain, ruled, size, switched, text } from './viewed.ts';

// value: an act as its confirmation says it (ADR-023), with the call that runs once it is confirmed (the call the page
// value: formed, and for an apply the digest of each plan drawn) and the command line that call is.
export type Act = Said & { readonly call: Call; readonly command: Command };

// value: the port every act goes through: it shows the confirmation and answers what the owner said, or none when he
// value: cancelled. The shell provides one that announces; the overlays provide the sheet.
export type Ask = (act: Act) => Promise<Answer | undefined>;

// value: a level as its confirmation names it: every machine, a machine by its own name, or a device by its name.
function levelName(view: View, level: string, call?: Call): string {
    if (call?.level !== undefined) {
        return levelTitle(call.level);
    }
    if (level === 'all') {
        return 'All machines';
    }
    const { device, machine } = placed(view, level);
    return machine?.name ?? device?.name ?? level;
}

function checked(call: Call, view: View): Said {
    const [machine, only] = [text(call, 'machine'), text(call, 'only')];
    if (only === '') {
        return plain(machine, {
            body: 'Spwn reads every setting of its Machinefile once more. Nothing on it changes.',
            title: `Check ${machine} now?`,
            verb: 'Check now',
        });
    }
    const name =
        (servedOf(view.machinefiles?.[machine]?.checks ?? []) ?? []).find((one) => one.id === only)
            ?.name ?? only;
    return plain(machine, {
        body: `Spwn reads this setting on ${machine} once more. Nothing on it changes.`,
        title: `Check ${name} again?`,
        verb: 'Check again',
    });
}

function restarted(view: View, id: string): Said {
    const silent = placed(view, id).machine?.agent === 'silent';
    const body = silent
        ? 'It has stopped answering. A restart asks it to shut down, then starts it again; nothing on its disk is lost.'
        : 'It shuts down cleanly and starts again; nothing on its disk is lost.';
    const sentence = silent
        ? 'It stopped answering. Nothing on its disk is lost.'
        : 'Nothing on its disk is lost.';
    return plain(
        id,
        { body, title: `Restart ${id}?`, verb: 'Restart' },
        { sentence, ...drawn(view, id, 'on') },
    );
}

function started(view: View, id: string): Said {
    const host = deviceName(view, placed(view, id).device?.id ?? id);
    const body = `It boots from its disk and takes ${size(view, id)} of ${host}'s memory. Nothing else changes.`;
    return plain(
        id,
        { body, title: `Start ${id}?`, verb: 'Start' },
        { sentence: 'It boots from its disk.', ...drawn(view, id, 'on') },
    );
}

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
        title: `Set ${text(call, 'name')} for ${levelName(view, level, call)}${text(call, 'with') === 'machines' ? ' and its machines' : ''}?`,
        verb: 'Set',
    });
}

function unset(call: Call, view: View): Said {
    const name =
        view.extensions?.find((one) => one.id === text(call, 'name'))?.name ?? text(call, 'name');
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

// value: a free of what a machine's tools rebuild, the one a need read on this Mac carries: no image, no disk left.
function emptied(call: Call, view: View): Said {
    const machine = text(call, 'device');
    return plain(machine, {
        body: 'Its caches are emptied; its tools rebuild them at their next run. Nothing of yours is lost.',
        title: `Free space on ${levelName(view, machine)}?`,
        verb: 'Free space',
    });
}

// value: a confirmation said in its title, its verb and its body.
function simple(target: string, [title, verb, body]: readonly [string, string, string]): Said {
    return plain(target, { body, title, verb });
}

// value: each act's words, as the demo's confirmations say them (demo v9, src/js/main.js `A`).
const SAID: Readonly<Record<string, (call: Call, view: View) => Said>> = {
    'accounts.sign-in': (call) =>
        simple(text(call, 'on'), [
            `Sign ${text(call, 'on')} in to GitHub?`,
            'Sign in',
            "A browser opens to sign in. The token goes to the vault, never to the machine's disk.",
        ]),
    'checks.run': checked,
    'devices.forget': (call, view) => unlinked(view, text(call, 'device'), call.windowDevice),
    'devices.link': (call) =>
        simple(text(call, 'name'), [
            `Link ${text(call, 'name')}?`,
            'Link',
            'Spwn connects over SSH to device-target in preferences.yaml and saves the outbound route here.',
        ]),
    'devices.reach': (call, view) =>
        simple(call.windowDevice ?? text(call, 'device'), [
            `Try to reach ${deviceName(view, call.windowDevice ?? text(call, 'device'))} now?`,
            'Try now',
            'Spwn calls it over SSH once more. Nothing on it changes.',
        ]),
    'images.update': (call) =>
        simple(text(call, 'image'), [
            'Update the macOS system image?',
            'Update',
            'New machines will start from the latest macOS. No existing machine changes.',
        ]),
    'machinefile.apply': applied,
    'machines.delete': (call, view) => deleted(view, text(call, 'name')),
    'machines.keep': (call) =>
        simple(text(call, 'machine'), [
            `Keep ${text(call, 'machine')} past tonight?`,
            'Keep it',
            'Nightly upkeep will not delete it; it becomes Kept. The rule stays on for every other bench.',
        ]),
    'machines.rebuild': (call) => rebuilding(text(call, 'machine')),
    'machines.restart': (call, view) => restarted(view, text(call, 'name')),
    'machines.start': (call, view) => started(view, text(call, 'name')),
    'machines.stop': stopped,
    'rules.choose': (call,view) => {
        const id=text(call,'machine');
        const sentence=view.rules?.rules.find(one=>one.id===text(call,'rule'))?.sentence;
        const mode=text(call,'choice');
        const change=mode==='inherit'?'Follow the fleet default':'Turn '+mode;
        return plain(id,{title:change+' for '+id+'?',verb:change,body:sentence??text(call,'rule')});
    },
    'operations.cancel':call=>plain(text(call,'id'),{title:'Cancel this operation?',verb:'Cancel operation',body:'Work already done can remain on disk.'},{danger:true}),
    'rules.disable': (call, view) => ruled(call, view, false),
    'rules.enable': (call, view) => ruled(call, view, true),
    'settings.refresh': (call) =>
        simple(text(call, 'machine'), [
            `Refresh ${text(call, 'name')} on ${text(call, 'machine')}?`,
            'Refresh',
            'Apply the pending setting now.',
        ]),
    'settings.set': set,
    'settings.unset': unset,
    'storage.free': (call, view) =>
        text(call, 'image') === '' && text(call, 'leftovers') !== 'yes'
            ? emptied(call, view)
            : freed(call, view),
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
// value: read in the fleet, so its line says where it runs.
function lined(call: Call, view: View): Call {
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
