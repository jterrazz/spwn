import type { Need } from '../../../application/fleet/model.ts';
import { hm, plural } from '../../../application/fleet/said.ts';
import { driftOf } from './checks.ts';
import type { Instants, Mutable } from './state.ts';

type Asked = (state: Mutable, at: Instants) => Need | undefined;

const silent: Asked = (state, at) => {
    const machine = state.machines['tmp-desktop1-build'];
    if (machine?.agent !== 'silent' || machine.vm !== 'running') {
        return;
    }
    return {
        band: 'now',
        id: 'silent',
        machine: 'tmp-desktop1-build',
        resolution: {
            call: { inputs: { name: 'tmp-desktop1-build' }, name: 'machines.restart' },
            kind: 'act',
            verb: 'Restart…',
        },
        sentence: `Spwn has not heard from it since ${hm(at.silent)}. A restart usually fixes this.`,
        text: 'stopped answering',
    };
};

const github: Asked = (state) => {
    if (state.signed || state.machines['development-linux'] === undefined) {
        return;
    }
    return {
        band: 'now',
        id: 'github',
        machine: 'development-linux',
        resolution: {
            call: {
                inputs: { account: 'github', on: 'development-linux' },
                name: 'accounts.sign-in',
            },
            kind: 'act',
            verb: 'Sign in…',
        },
        sentence: 'Since yesterday, pushing code from it fails.',
        text: 'signed out of GitHub',
    };
};

const disk: Asked = (state) => {
    if (state.freed) {
        return;
    }
    return {
        alternative: { label: 'See what', route: 'machine/mac-mini/storage' },
        band: 'now',
        id: 'disk',
        machine: 'mac-mini',
        resolution: {
            call: {
                inputs: { device: 'mac-mini', image: 'macos-sequoia-base', leftovers: 'yes' },
                name: 'storage.free',
            },
            kind: 'act',
            verb: 'Free space…',
        },
        sentence: '41 GB can be freed: an unused system image and a leftover disk.',
        text: 'its disk is 86 % full',
    };
};

// value: the programs of development-macos that differ; an apply changes every one, as no pick is kept here.
const drift: Asked = (state, at) => {
    const differ =
        state.machines['development-macos'] === undefined
            ? 0
            : driftOf(state, at, 'development-macos').length;
    if (differ === 0) {
        return;
    }
    return {
        alternative: { label: 'See what differs', route: 'machine/development-macos/machinefile' },
        band: 'will',
        id: 'drift',
        machine: 'development-macos',
        resolution: {
            call: { inputs: { machines: ['development-macos'] }, name: 'machinefile.apply' },
            kind: 'act',
            verb: `Apply ${plural(differ, 'change')}…`,
        },
        sentence: 'Node is behind and xcodes is missing.',
        text: `${plural(differ, 'program')} differ`,
    };
};

const image: Asked = (state) => {
    if (state.image) {
        return;
    }
    return {
        band: 'will',
        id: 'img',
        machine: 'mac-mini',
        resolution: {
            call: { inputs: { image: 'macos-tahoe-base' }, name: 'images.update' },
            kind: 'act',
            verb: 'Update…',
        },
        sentence: 'New machines would start 9 days behind. No existing machine changes.',
        text: 'its macOS system image is 9 days old',
    };
};

const system: Asked = () => ({
    band: 'will',
    id: 'os',
    machine: 'macbook-pro',
    resolution: { kind: 'place', where: 'In System Settings › General › Software Update' },
    sentence: 'Spwn does not install macOS updates.',
    text: 'macOS 26.2 waits to be installed',
});

const bench: Asked = (state) => {
    if (state.machines['tmp-bench4']?.life !== 'temporary') {
        return;
    }
    return {
        band: 'wait',
        id: 'bench',
        machine: 'tmp-bench4',
        resolution: {
            call: { inputs: { machine: 'tmp-bench4' }, name: 'machines.keep' },
            kind: 'act',
            verb: 'Keep it…',
        },
        sentence: 'A build bench older than a day is deleted by Nightly upkeep.',
        text: `deleted tonight at ${state.upkeep}`,
    };
};

// value: what needs the owner, the subject first, one verb or the place where it is fixed, in the demo's order
// value: (demo v9, state.js `needs`).
const ASKED: readonly Asked[] = [silent, github, disk, drift, image, system, bench];

export function needsOf(state: Mutable, at: Instants): readonly Need[] {
    if (state.calm) {
        return [];
    }
    return ASKED.flatMap((asked) => asked(state, at) ?? []);
}
