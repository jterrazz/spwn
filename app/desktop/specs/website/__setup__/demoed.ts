import type { Contribution, Engine } from '../../../src/application/gateway/engine.ts';
import type { Shell } from '../../../src/application/gateway/shell.ts';
import { contributions } from '../../../src/composition/contributions.generated.ts';
import { demoEngine } from '../../../src/infrastructure/outbound/demo/demo.ts';
import type { Variant } from '../../../src/infrastructure/outbound/demo/variant.ts';
import { STAND_INS } from './stand-ins.ts';

// value: the outlines of the Agent and OS spaces the demo still draws, which the program no longer lists (BETA-CUT):
// value: they leave with the demo's dead pages of those spaces, at GO-DELETE (PLAN-TS amendment 117 (c)).
const OUTLINES: readonly (readonly [after: string, outline: Contribution])[] = [
    [
        'automations',
        {
            checks: [],
            histories: [],
            listed: { icon: 'link', order: 1 },
            name: 'bridge',
            outline: true,
            space: 'agent',
            title: 'Bridge',
        },
    ],
    [
        'bridge',
        {
            checks: [],
            histories: [],
            listed: { icon: 'shapes', order: 2 },
            name: 'design',
            outline: true,
            space: 'os',
            title: 'Design',
        },
    ],
    [
        'servers',
        {
            checks: [],
            histories: [],
            listed: { icon: 'checklist', order: 1 },
            name: 'specbook',
            outline: true,
            space: 'os',
            title: 'Specs',
        },
    ],
];

// value: the program's extensions, each outline of the demo placed after the one the old list put it after.
function demoContributions(): readonly Contribution[] {
    return contributions.flatMap((one) => [
        one,
        ...OUTLINES.filter(([after]) => after === one.name).flatMap(([, outline]) => [
            outline,
            ...OUTLINES.filter(([after]) => after === outline.name).map(([, next]) => next),
        ]),
    ]);
}

/** The demo in the variant asked, with the program's extensions, their stand-ins, and what the shell hands it. */
export function demoed(variant: Variant, shell: Pick<Shell, 'allow' | 'app' | 'mac'>): Engine {
    return demoEngine(variant, demoContributions(), STAND_INS, shell);
}
