import { named } from '../../../../../application/gateway/shell.ts';
import type { Pose } from '../../parts/ghost.tsx';
import type { Said, Walked } from './guiding.ts';

export type Step = 'close' | 'machines' | 'name' | 'reach' | 'ready';

// value: what each step is called by its dot.
export const LABEL: Readonly<Record<Step, string>> = {
    close: 'Keep Spwn close',
    machines: 'Run machines here',
    name: 'Name this Mac',
    reach: 'Reach your machines',
    ready: 'Ready',
};

export const FOOT = 'Nothing here is forced. Skip any step and Spwn still runs.';

// value: the prompt macOS shows for Local Network, as the step previews it.
export const PROMPT = '“Spwn” would like to find and connect to devices on your local network.';

const SILICON = 'Apple silicon';

// invariant: four steps, and a fifth before Ready only where the engine asks this account to be set up for machines.
export function stepsOf(walked: Walked): readonly Step[] {
    return [
        'name',
        'reach',
        'close',
        ...(walked.machines === undefined ? [] : ['machines' as const]),
        'ready',
    ];
}

// value: the check of this device as facts, one per thing read: its chip, said even beside a disk that is short, and
// value: the room on its disk.
function checks({ chip, said: [tone, text] }: Walked['mac']): readonly Said[] {
    const parts = text.split(' · ').map((part): Said => [tone, part]);
    return chip === 'apple' && !text.startsWith(SILICON) ? [['ok', SILICON], ...parts] : parts;
}

// value: how the hypervisor's copy is held, in the engine's own word, and the tone of it.
function held(hypervisor: NonNullable<Walked['hypervisor']>): Said {
    const word = hypervisor.trust.replaceAll('-', ' ');
    const tone =
        hypervisor.trust === 'trusted' ? 'ok' : hypervisor.trust === 'untrusted' ? 'bad' : 'off';
    return [tone, `${hypervisor.name}, ${word}`];
}

/** What the name step says it checked: this device, then the hypervisor once the engine answered it. */
export function factsOf(walked: Walked): readonly Said[] {
    return [
        ...checks(walked.mac),
        ...(walked.hypervisor === undefined ? [] : [held(walked.hypervisor)]),
    ];
}

/** The check of this device as one state, as Ready sums it. */
export function checkedAs(mac: Walked['mac']): Said {
    return [
        mac.said[0],
        checks(mac)
            .map(([, text]) => text)
            .join(' · '),
    ];
}

const missing = (walked: Walked): boolean => walked.network.found !== 'allowed';

// invariant: the ghost sleeps through the walk and wakes at Ready: it breathes when nothing is missing, and looks on
// invariant: where Local Network is not allowed or no machine can run here.
export function poseOf(step: Step, walked: Walked): Pose {
    if (step !== 'ready') {
        return 'sleep';
    }
    return missing(walked) || walked.mac.chip === 'other' ? 'look' : 'breath';
}

export type Head = { readonly need?: string; readonly said: string; readonly title: string };

// value: what Local Network says under its question, by what the last ask found.
const REACHED: Readonly<Record<Walked['network']['found'], string>> = {
    allowed: 'macOS lets Spwn through. Your machines can answer.',
    'not-yet': 'macOS has not let Spwn through yet. Choose Allow in its prompt, then try again.',
    refused: 'macOS refused. A new machine would never answer.',
    untried: 'macOS asks once. Choose Allow: your machines answer over the local network.',
};

// value: what Ready says where something is missing: no machine can run here, or Local Network is not allowed.
function lacking(walked: Walked): Head | undefined {
    if (walked.mac.chip === 'other') {
        return {
            said: 'Its chip is not Apple silicon. Spwn still opens here, and drives the machines of your other Macs once they are paired.',
            title: 'Spwn runs no machine on this Mac',
        };
    }
    return missing(walked)
        ? {
              said: 'Local Network: find it in Settings, under Permissions, and in the Inbox. Spwn reminds you once per version.',
              title: 'Spwn runs. One thing is missing.',
          }
        : undefined;
}

const HEADS: Readonly<Record<Exclude<Step, 'ready'>, (walked: Walked) => Head>> = {
    close: () => ({
        need: 'Optional',
        said: 'Both can change later, in Settings.',
        title: 'Keep Spwn close',
    }),
    machines: () => ({
        need: 'Needed to run machines',
        said: 'Your account becomes the one whose engine runs machines here. Only one account of a Mac should.',
        title: 'Run machines on this Mac?',
    }),
    name: () => ({ said: 'Its name in your fleet.', title: 'What do you call this Mac?' }),
    reach: (walked) => ({
        need: 'Needed to reach your machines',
        said: REACHED[walked.network.found],
        title: 'Let Spwn reach your machines',
    }),
};

// invariant: every sentence of a step names the app the window is drawn in; the name the owner typed is his own
// invariant: words and is never renamed, so Ready says it as typed, and the app's name where none was.
/** The question a step asks, what it says under it, and what is needed of it. */
export function headOf(
    step: Step,
    walked: Walked,
    drawn: { readonly app: string; readonly name: string },
): Head {
    const { app, name } = drawn;
    const head = step === 'ready' ? lacking(walked) : HEADS[step](walked);
    if (head === undefined) {
        return {
            said: 'Everything stays in Settings, under Permissions.',
            title: `${name === '' ? app : name} is ready`,
        };
    }
    return {
        ...(head.need === undefined ? {} : { need: head.need }),
        said: named(head.said, app),
        title: named(head.title, app),
    };
}

// value: Local Network as Ready sums it.
const SUMMED: Readonly<Record<Walked['network']['found'], Said>> = {
    allowed: ['ok', 'Allowed'],
    'not-yet': ['warn', 'Not allowed yet'],
    refused: ['warn', 'Not allowed'],
    untried: ['warn', 'Not checked'],
};

// invariant: the login item says On or Off where a press turns it, and the desktop's own words where macOS holds it
// invariant: or nothing was read.
export function loginAs(login: Walked['login']): Said {
    if (login.on) {
        return ['ok', 'On'];
    }
    return login.switched ? ['off', 'Off'] : login.said;
}

// value: Notifications turned off in macOS say so; every other state is said in the desktop's own words.
export function notifiedAs(notifications: Walked['notifications']): Said {
    return notifications.said[0] === 'bad' ? ['bad', 'Turned off'] : notifications.said;
}

/** What Ready sums, row by row: this device, Local Network, the login item and Notifications. */
export function summed(walked: Walked): readonly (readonly [label: string, said: Said])[] {
    return [
        ['This Mac', checkedAs(walked.mac)],
        ['Local Network', SUMMED[walked.network.found]],
        ['Open at login', loginAs(walked.login)],
        ['Notifications', notifiedAs(walked.notifications)],
    ];
}
