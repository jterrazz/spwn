import { applied, stopped } from './applied.ts';
import type { Command } from './commands.ts';
import { commandOf } from './commands.ts';
import { deleted, rebuilt, unlinked } from './erased.ts';
import type { Answer } from './gateway.ts';
import type { Call } from './model.ts';
import { servedOf } from './read.ts';
import { gb, NB } from './said.ts';
import type { Said, View } from './viewed.ts';
import { deviceName, drawn, placed, plain, size, text } from './viewed.ts';

// value: an act as its confirmation says it (ADR-023), with its call and the command line that call is.
export type Act = Said & { readonly call: Call; readonly command: Command };

// value: the port every act goes through: it shows the confirmation and answers what the owner said, or none when he
// value: cancelled. The shell provides one that announces; the overlays provide the sheet.
export type Ask = (act: Act) => Promise<Answer | undefined>;

const levelName = (view: View, level: string): string =>
    level === 'all' ? 'All machines' : deviceName(view, level);

function checked(call: Call, view: View): Said {
    const [machine, only] = [text(call, 'machine'), text(call, 'only')];
    if (only === '') {
        return plain(
            machine,
            {
                body: 'Spwn reads every setting of its Machinefile once more. Nothing on it changes.',
                title: `Check ${machine} now?`,
                verb: 'Check now',
            },
            { usual: 1500 },
        );
    }
    const name =
        (servedOf(view.machinefiles?.[machine]?.checks ?? []) ?? []).find((one) => one.id === only)
            ?.name ?? only;
    return plain(
        machine,
        {
            body: `Spwn reads this setting on ${machine} once more. Nothing on it changes.`,
            title: `Check ${name} again?`,
            verb: 'Check again',
        },
        { usual: 1000 },
    );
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
        { sentence, usual: 4500, ...drawn(view, id, 'on') },
    );
}

function started(view: View, id: string): Said {
    const host = deviceName(view, placed(view, id).device?.id ?? id);
    const body = `It boots from its disk and takes ${size(view, id)} of ${host}'s memory. Nothing else changes.`;
    return plain(
        id,
        { body, title: `Start ${id}?`, verb: 'Start' },
        { sentence: 'It boots from its disk.', usual: 4400, ...drawn(view, id, 'on') },
    );
}

function set(call: Call, view: View): Said {
    const level = text(call, 'for');
    if (text(call, 'name') === 'awake' && text(call, 'value') === 'off') {
        return plain(level, {
            body: 'It may sleep when idle; its running machines pause while it sleeps.',
            title: `Stop keeping ${deviceName(view, level)} awake?`,
            verb: 'Stop keeping awake',
        });
    }
    return plain(level, {
        body: `${text(call, 'value')}.`,
        title: `Set ${text(call, 'name')} for ${levelName(view, level)}?`,
        verb: 'Set',
    });
}

function unset(call: Call, view: View): Said {
    const name =
        view.extensions?.find((one) => one.id === text(call, 'name'))?.name ?? text(call, 'name');
    const level = text(call, 'for');
    return plain(
        level,
        {
            body: 'Each machine below falls back to the level above, or loses the value.',
            title: `Remove ${name} for ${levelName(view, level)}?`,
            verb: 'Remove',
        },
        { danger: true },
    );
}

function freed(call: Call, view: View): Said {
    const device = text(call, 'device');
    return plain(
        device,
        {
            body: 'These are deleted. No machine uses them.',
            title: `Free 41${NB}GB on ${deviceName(view, device)}?`,
            verb: `Free 41${NB}GB`,
        },
        {
            consequences: [
                { text: `macos-sequoia-base, a system image · ${gb(38)}` },
                { text: `The disk left by tmp-bench3 · ${gb(3)}` },
            ],
            danger: true,
            usual: 3000,
        },
    );
}

function ruled(call: Call, view: View, on: boolean): Said {
    const sentence = view.rules?.rules[Number(text(call, 'rule')) - 1]?.sentence ?? '';
    const verb = on ? 'Turn on' : 'Turn off';
    return plain(text(call, 'rule'), { body: sentence, title: `${verb} this rule?`, verb });
}

// value: a confirmation said in its title, its verb and its body, and how long it usually takes when that is known.
function simple(
    target: string,
    [title, verb, body]: readonly [string, string, string],
    usual?: number,
): Said {
    return plain(target, { body, title, verb }, usual === undefined ? {} : { usual });
}

// value: each act's words, as the demo's confirmations say them (demo v9, src/js/main.js `A`).
const SAID: Readonly<Record<string, (call: Call, view: View) => Said>> = {
    'accounts.sign-in': (call) =>
        simple(
            text(call, 'on'),
            [
                `Sign ${text(call, 'on')} in to GitHub?`,
                'Sign in',
                "A browser opens to sign in. The token goes to the vault, never to the machine's disk.",
            ],
            2500,
        ),
    'checks.run': checked,
    'devices.forget': (call, view) => unlinked(view, text(call, 'device')),
    'devices.reach': (call, view) =>
        simple(
            text(call, 'device'),
            [
                `Try to reach ${deviceName(view, text(call, 'device'))} now?`,
                'Try now',
                'Spwn calls it over the tailnet once more. Nothing on it changes.',
            ],
            1500,
        ),
    'images.update': (call) =>
        simple(
            text(call, 'image'),
            [
                'Update the macOS system image?',
                'Update',
                'New machines will start from the latest macOS. No existing machine changes.',
            ],
            4000,
        ),
    'machinefile.apply': applied,
    'machines.backup': (call) =>
        simple(
            text(call, 'name'),
            [
                `Back up ${text(call, 'name')} now?`,
                'Back up',
                'A copy of its own data is made; it keeps running.',
            ],
            4000,
        ),
    'machines.delete': (call, view) => deleted(view, text(call, 'name')),
    'machines.keep': (call) =>
        simple(text(call, 'name'), [
            `Keep ${text(call, 'name')} past tonight?`,
            'Keep it',
            'Nightly upkeep will not delete it; it becomes Kept. The rule stays on for every other bench.',
        ]),
    'machines.rebuild': (call, view) => rebuilt(view, text(call, 'name')),
    'machines.restart': (call, view) => restarted(view, text(call, 'name')),
    'machines.start': (call, view) => started(view, text(call, 'name')),
    'machines.stop': stopped,
    'rules.disable': (call, view) => ruled(call, view, false),
    'rules.enable': (call, view) => ruled(call, view, true),
    'settings.set': set,
    'settings.unset': unset,
    'storage.free': freed,
    'upkeep.set': (call) =>
        simple('upkeep', [
            `Run Nightly upkeep at ${text(call, 'at')}?`,
            'Change',
            `Nightly upkeep runs at ${text(call, 'at')}.`,
        ]),
};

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

// invariant: every act is said from its call and the fleet last read, and its command line is formed by commandOf
// alone; a call the source does not carry keeps its words and draws its button closed.
export function actOf(call: Call, view: View, built: (name: string) => boolean): Act {
    const said = SAID[call.name]?.(call, view) ?? named(call);
    return { ...said, call, command: commandOf(call, built) };
}
