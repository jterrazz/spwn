import { component } from '@jterrazz/test';

import { settled, stagedOver } from '../../../composition/__tests__/page-over';
import { isRecord } from '../../../domain/request-key';
import { recordingFor } from '../../../infrastructure/outbound/engine-replay/recordings';
import type { Recording } from '../../../infrastructure/outbound/engine-replay/replay';
import { EngineProvider } from '../../dependencies/dependencies';
import { PAGES } from '../../screens/registry';
import { carriesCommand } from '../../ui/command';
import { codesOf, wordOf } from '../../words/engine-words';
import { PLAIN_PAGES, TABS, tabsOf } from '../route';
import type { Route } from '../route';
import { Window } from '../window';
import { routeTo } from './routes';

export const WORLDS = Object.keys(
    import.meta.glob('../../../fixtures/worlds/*/engine.read.json'),
).map((path) => path.split('/').at(-2) ?? '');

const EVERY_WORLD = new Map(
    await Promise.all(WORLDS.map(async (world) => [world, await recordingFor(world)] as const)),
);

// value: what a world holds as data, not as a sentence of the window's: a VM's own log, and the disk row Machines names
// value: after its own package, `station`, until the product's rename reaches its files.
const DATA: readonly RegExp[] = [
    /^\s*- log "Log lines"/u,
    /\.local\/state\/station\/logs/u,
    /^\s*- button "Free station"/u,
];

const VERBS = new Set(codesOf('OverviewVerb').map((code) => wordOf('OverviewVerb', code).Word));

function findingsIn(text: string): string[] {
    return text
        .split('\n')
        .filter(
            (line) =>
                (carriesCommand(line) && !DATA.some((data) => data.test(line))) ||
                VERBS.has(line.trim()),
        )
        .map((line) => line.trim());
}

function namesOf(value: unknown): string[] {
    return isRecord(value) && typeof value.Name === 'string' ? [value.Name] : [];
}

function listedIn(recording: Recording): { macs: string[]; vms: string[] } {
    const listed = recording.exchanges.find((one) => one.request.watch === 'machines.list');
    const answer = listed?.answers.find((one) => isRecord(one) && isRecord(one.out));
    const all = isRecord(answer) && isRecord(answer.out) ? answer.out.All : undefined;
    const macs: unknown[] = isRecord(all) && Array.isArray(all.Macs) ? all.Macs : [];
    return {
        macs: macs.flatMap(namesOf),
        vms: macs.flatMap((mac) =>
            isRecord(mac) && Array.isArray(mac.VMs) ? mac.VMs.flatMap(namesOf) : [],
        ),
    };
}

function routesOf(recording: Recording): Route[] {
    const { macs, vms } = listedIn(recording);
    return [
        ...PLAIN_PAGES.filter((page) => page !== 'gallery').map((page): Route => ({ page })),
        ...macs.flatMap((mac) => tabsOf(undefined).map((tab) => routeTo(mac, tab))),
        ...vms.flatMap((vm) => TABS.map((tab) => routeTo(vm, tab))),
    ];
}

function nameOf(route: Route): string {
    return route.page === 'machine' ? `${route.machine} ${route.tab}` : route.page;
}

type Read = (route: Route, text: string, primaries: number) => string[];

async function walkOver(world: string, read: Read): Promise<string[]> {
    const recording = EVERY_WORLD.get(world);
    if (recording === undefined) {
        throw new Error(`${world} is not loaded`);
    }
    const found: string[] = [];
    for (const route of routesOf(recording)) {
        const { dependencies, stage } = stagedOver(recording);
        const ui = (
            <EngineProvider dependencies={dependencies}>
                <Window initial={route} pages={PAGES} />
            </EngineProvider>
        );
        let primaries = 0;
        const result = await component.render(ui, async () => {
            await settled(stage);
            primaries = [...document.querySelectorAll('button')].filter((one) =>
                one.className.includes('primary'),
            ).length;
        });
        found.push(...read(route, result.tree.text, primaries));
    }
    return [...new Set(found)];
}

// value: every line of every page and tab of one world that carries a command, the old name, a config path or a bare verb.
export async function commandsDrawnOver(world: string): Promise<string[]> {
    return await walkOver(world, (route, text) =>
        findingsIn(text).map((line) => `${nameOf(route)} | ${line}`),
    );
}

// value: every page and tab of one world that draws more than one white primary button once its exchanges have played.
export async function primariesDrawnOver(world: string): Promise<string[]> {
    return await walkOver(world, (route, _text, primaries) =>
        primaries > 1 ? [`${nameOf(route)} | ${String(primaries)} primary buttons`] : [],
    );
}
