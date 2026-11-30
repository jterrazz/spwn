import { component, waitUntil } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Out } from '../../../../application/ports/engine.port';
import { machineKey } from '../../../../domain/machines/machines';
import { documentPresence } from '../../../../infrastructure/outbound/document-presence/document-presence';
import { Client } from '../../../../infrastructure/outbound/engine-link/client';
import { recordingsOf } from '../../../../infrastructure/outbound/engine-replay/recordings';
import { stagedReplay } from '../../../../infrastructure/outbound/engine-replay/replay';
import type {
    Exchange,
    Recording,
    Stage,
} from '../../../../infrastructure/outbound/engine-replay/replay';
import { NO_OPENER } from '../../../../infrastructure/outbound/opener-tauri/tauri-opener';
import { EngineProvider } from '../../../dependencies/dependencies';
import { PINNED } from '../../../navigation/__tests__/pinned';
import { tabsOf } from '../../../navigation/route';
import type { Route, Tab } from '../../../navigation/route';
import { Window } from '../../../navigation/window';
import { PAGES } from '../../registry';

const WORLD = 'mini-workspace';
const recordingFor = await recordingsOf(WORLD);
const NAME = 'ci-1';
const FAR_MAC = 'mac-mini';
const FAR = machineKey({ Name: FAR_MAC }, NAME);
const FAR_PAGE: Route = { machine: FAR, page: 'machine', tab: 'Overview' };
const FAR_MAC_PAGE: Route = {
    machine: machineKey({ Name: FAR_MAC }),
    page: 'machine',
    tab: 'Overview',
};

type Listed = { out: Out<'machines.list'> };

function isListed(answer: unknown): answer is Listed {
    return typeof answer === 'object' && answer !== null && 'out' in answer;
}

function twin(answer: Listed) {
    const held = (answer.out.All.Macs ?? []).flatMap((mac) => mac.VMs ?? []);
    return held.find((vm) => vm.Name === NAME);
}

// value: the answer with the far Mac's workspace held by this Mac too, under the same name.
function doubled(answer: unknown): unknown {
    const own = isListed(answer) ? twin(answer) : undefined;
    if (!isListed(answer) || own === undefined) {
        return answer;
    }
    const macs = (answer.out.All.Macs ?? []).map((mac) =>
        mac.ThisMac ? { ...mac, VMs: [...(mac.VMs ?? []), own] } : mac,
    );
    return { ...answer, out: { ...answer.out, All: { ...answer.out.All, Macs: macs } } };
}

function asksDrift(exchange: Exchange, input: unknown): boolean {
    const { call } = exchange.request;
    return call === 'machinefile.drift' && JSON.stringify(exchange.request.in) === input;
}

// value: the world with the name on both Macs, and the far workspace's drift read (the world records it not found,
// value: which draws its file without a link): it answers as the drift of a built-in file does.
function oneNameOnTwoMacs(): Recording {
    const recording = recordingFor(WORLD);
    const file = JSON.stringify({ Machinefile: 'base-ubuntu' });
    const read = recording.exchanges.find((exchange) => asksDrift(exchange, file));
    const far = JSON.stringify({ Machine: FAR });
    return {
        ...recording,
        exchanges: recording.exchanges.map((exchange) => {
            if (exchange.request.watch === 'machines.list') {
                return { ...exchange, answers: exchange.answers.map(doubled) };
            }
            return read && asksDrift(exchange, far)
                ? { ...exchange, answers: read.answers }
                : exchange;
        }),
    };
}

function tabsOfFar(): readonly Tab[] {
    const listed = recordingFor(WORLD)
        .exchanges.filter((exchange) => exchange.request.watch === 'machines.list')
        .flatMap((exchange) => exchange.answers)
        .filter(isListed);
    const vm = listed.map(twin).find((one) => one !== undefined);
    return tabsOf(vm).filter((tab) => tab !== 'Overview');
}

type Walk = { routes: Route[]; stage: Stage };

function windowOn(initial: Route, walk: Walk) {
    const dependencies = {
        engine: new Client(walk.stage.transport),
        opener: NO_OPENER,
        presence: documentPresence(),
    };
    const onRoute = (route: Route) => {
        walk.routes.push(route);
    };
    return (
        <EngineProvider dependencies={dependencies}>
            <Window initial={initial} memory={PINNED} onRoute={onRoute} pages={PAGES} />
        </EngineProvider>
    );
}

function walkOf(): Walk {
    return { routes: [], stage: stagedReplay(oneNameOnTwoMacs()) };
}

function drawn(selector: string, text: string): HTMLElement | undefined {
    const all = [...document.querySelectorAll<HTMLElement>(`main ${selector}`)];
    return all.findLast((one) => (one.textContent ?? '').startsWith(text));
}

// value: a click on the last element of the page that starts with that text, then the route it led to.
async function press(walk: Walk, selector: string, text: string): Promise<string> {
    await waitUntil(() => drawn(selector, text) !== undefined, { why: `${text} drawn` });
    const before = walk.routes.length;
    drawn(selector, text)?.click();
    await waitUntil(() => walk.routes.length > before, { why: `${text} led somewhere` });
    const route = walk.routes.at(-1);
    return route?.page === 'machine' ? `${route.machine} ${route.tab}` : (route?.page ?? '');
}

type Asked = { said: string; call: unknown; target: unknown };

function askedOf(stage: Stage): Asked[] {
    return stage.asked().map((request) => ({
        call: 'call' in request ? request.call : undefined,
        said: JSON.stringify(request),
        target: 'target' in request ? request.target : undefined,
    }));
}

// value: what was asked of this Mac's machine of the name: a request aimed at it, or one asked of this Mac's engine
// value: that names it bare in its input.
function aimedAtThisMacs(stage: Stage): string[] {
    const own = `"target":${JSON.stringify({ name: NAME })}`;
    const bare = `":"${NAME}"`;
    return askedOf(stage)
        .filter(
            ({ said, target }) =>
                said.includes(own) || (target === undefined && said.includes(bare)),
        )
        .map(({ said }) => said);
}

const LINKS = ['All ports', 'All sign-ins', 'Plan', 'Packages'] as const;
const LINKED: readonly Tab[] = ['Ports', 'Sign-ins', 'Packages', 'Packages'];
const NOT_A_TAB = 'button:not([role="tab"])';
const TAB = '[role="tab"]';

describe('header', () => {
    test("another Mac's page stays that Mac's across every tab and every link of its Overview, with the name on this Mac too", async () => {
        // Given - ci-1 on this Mac and on mac-mini, the window opened on mac-mini's
        const walk = walkOf();
        const tabs = tabsOfFar();
        const led: string[] = [];

        // When - every tab is clicked, then every link of its Overview, back to the Overview each time
        await component.render(windowOn(FAR_PAGE, walk), async () => {
            for (const tab of tabs) {
                led.push(await press(walk, TAB, tab), await press(walk, TAB, 'Overview'));
            }
            for (const link of LINKS) {
                led.push(await press(walk, NOT_A_TAB, link), await press(walk, TAB, 'Overview'));
            }
        });

        // Then - each led to mac-mini's ci-1, and nothing was asked of this Mac's
        const walked = [...tabs, ...LINKED];
        expect(led).toStrictEqual(walked.flatMap((tab) => [`${FAR} ${tab}`, `${FAR} Overview`]));
        expect(tabs.length).toBeGreaterThan(1);
        expect(aimedAtThisMacs(walk.stage)).toStrictEqual([]);
    });

    test("another Mac's row opens that Mac's machine from its Mac's Overview, from Storage and from Home", async () => {
        // Given - ci-1 on this Mac and on mac-mini, this Mac listed first
        const led: string[] = [];
        const mac = walkOf();
        const storage = walkOf();
        const home = walkOf();

        // When - the last ci-1 row of each page is opened: mac-mini's
        await component.render(windowOn(FAR_MAC_PAGE, mac), async () => {
            led.push(await press(mac, 'button', NAME));
        });
        await component.render(windowOn({ page: 'storage' }, storage), async () => {
            led.push(await press(storage, 'button', NAME));
        });
        await component.render(windowOn({ page: 'home' }, home), async () => {
            await waitUntil(() => drawn('button', NAME) !== undefined, { why: 'the Macs drawn' });
            drawn('button', NAME)?.click();
            led.push(await press(home, 'button', `Open ${NAME}`));
        });

        // Then - each opened mac-mini's ci-1, by its address
        expect(led).toStrictEqual([`${FAR} Overview`, `${FAR} Storage`, `${FAR} Overview`]);
    });

    test("a gesture of another Mac's page is sent to that Mac, and none to this Mac's machine of the name", async () => {
        // Given - mac-mini's ci-1 page, with a ci-1 on this Mac too
        const walk = walkOf();
        const stopped = () => askedOf(walk.stage).find((one) => one.call === 'machines.stop');

        // When - Stop is clicked
        await component.render(windowOn(FAR_PAGE, walk), async () => {
            await waitUntil(() => drawn('button', 'Stop') !== undefined, { why: 'Stop drawn' });
            drawn('button', 'Stop')?.click();
            await waitUntil(() => stopped() !== undefined, { why: 'machines.stop sent' });
        });

        // Then - mac-mini is asked to stop its ci-1, and this Mac's ci-1 is asked nothing
        expect(stopped()?.target).toStrictEqual({ name: FAR_MAC });
        expect(aimedAtThisMacs(walk.stage)).toStrictEqual([]);
    });
});
