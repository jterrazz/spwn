import type { StandIns } from '../../../src/infrastructure/outbound/demo/stand-in.ts';

// invariant: the demo is a proof fixture: what stands in for each extension the program lists is written here, by
// invariant: the name of its page, the one place of the desktop beside the list of the program that may say it. The
// invariant: proof build, the stories, the measure and a build of development hand it to the demo; a release holds
// invariant: none of it. An extension that is an outline stays one until its lot makes it living.
/** What the pages of the extensions read in the reference, on every machine and on each Mac. */
export const STAND_INS: StandIns = {
    accounts: { onMachine: { says: '1 sign-in needs you' } },
    activity: { onMachine: { says: 'CPU 22 % · 6.1 GB' } },
    automations: { onMachine: { says: '1 job runs by itself' } },
    awake: {
        onMac: {
            'Mac mini': {
                says: 'the always-on policy',
                state: { text: 'Never sleeps', tone: 'ok' },
            },
            'This Mac': {
                says: 'no keep-awake held',
                state: { text: 'Sleeps normally', tone: 'ok' },
            },
        },
    },
    ports: { onMachine: { says: '2 listening · 1 shared' } },
    storage: { onMachine: { says: '41 of 64 GB' } },
};
