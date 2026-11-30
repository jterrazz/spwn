import type { StandIns } from '../../../src/infrastructure/outbound/demo/stand-in.ts';
import { accounts } from './pages/accounts.ts';
import { automations } from './pages/automations.ts';
import { awake } from './pages/awake.ts';
import { design } from './pages/design.ts';
import { ports } from './pages/ports.ts';
import { servers } from './pages/servers.ts';
import { specbook } from './pages/specbook.ts';
import { storage } from './pages/storage.ts';

// invariant: the demo is a proof fixture: what stands in for each extension the program lists is written here, by the
// invariant: name of its page, and the document of a page it draws beside, in `pages/`: the one place of the
// invariant: desktop beside the list of the program that may say it. The proof build, the stories, the measure and a
// invariant: build of development hand it to the demo; a release holds none of it. An extension that is an outline
// invariant: stays one until its lot makes it living.
/** What the pages of the extensions read in the reference, on every machine and on each Mac. */
export const STAND_INS: StandIns = {
    accounts: { onMachine: { says: '1 sign-in needs you' }, page: accounts },
    activity: { onMachine: { says: 'CPU 22 % · 6.1 GB' } },
    automations: { onMachine: { says: '1 job runs by itself' }, page: automations },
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
        page: awake,
    },
    design: { page: design },
    ports: { onMachine: { says: '2 listening · 1 shared' }, page: ports },
    servers: {
        offOnMachine: true,
        onMachine: { says: 'off · starts with its Mac' },
        page: servers,
    },
    specbook: { page: specbook },
    storage: { onMachine: { says: '41 of 64 GB' }, page: storage },
};
