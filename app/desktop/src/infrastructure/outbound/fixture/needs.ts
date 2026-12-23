import type { Need } from '../../../application/fleet/model.ts';
import { hm } from '../../../application/fleet/said.ts';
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
        sentence: '41 GB can be freed.',
        text: 'its disk is 86% full',
    };
};

// value: what needs the owner, the subject first, one verb or the place where it is fixed, in the demo's order
// value: (demo v9, state.js `needs`).
const ASKED: readonly Asked[] = [silent, github, disk];

export function needsOf(state: Mutable, at: Instants): readonly Need[] {
    if (state.calm) {
        return [];
    }
    return ASKED.flatMap((asked) => asked(state, at) ?? []);
}
