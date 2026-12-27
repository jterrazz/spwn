import type { Fixture } from '../../__setup__/bites.ts';

const window = 'apps/desktop/src/infrastructure/inbound/window';
const sheet = `${window}/parts/parts.css`;
const part = `${window}/parts/part.ts`;

const forever =
    'without an end, so a window where nothing happens repaints: give it a count, or a name in still.ts with the state that ends it';

export const fixturesD09: readonly Fixture[] = [
    {
        rule: 'D-09',
        breaks: 'a style of the window that moves for ever',
        patch: {
            [sheet]:
                '/* gfill infinite */\n.ghost .gb {\n    animation: gbreath 4s cubic-bezier(0, 0, 1, 1) infinite;\n}\n.gf {\n    animation: gfill 1s steps(5) infinite;\n}\n',
        },
        says: [`${sheet}: line 3 moves gbreath ${forever}`],
    },
    {
        rule: 'D-09',
        breaks: 'a count without an end said apart from its movement',
        patch: {
            [sheet]: '.gf {\n    animation-name: gfill;\n    animation-iteration-count: infinite;\n}\n',
        },
        says: [`${sheet}: line 3 moves infinite ${forever}`],
    },
    {
        rule: 'D-09',
        breaks: 'a movement of the list drawn at each refresh of the screen',
        patch: { [sheet]: '.gf {\n    animation: gfill 1.4s ease-in-out infinite;\n}\n' },
        says: [
            `${sheet}: line 2 moves gfill without an end at each refresh of the screen: draw it with steps(), a few images a second`,
        ],
    },
    {
        rule: 'D-09',
        breaks: 'a loop of frames, a timer and an endless count in the code of the window',
        patch: {
            [part]:
                "export function turn(part: Element): void {\n    part.animate([], { duration: 1000, iterations: Infinity });\n    setInterval(() => undefined, 16);\n    requestAnimationFrame(() => turn(part));\n}\nexport const style = { animation: 'spin 1s infinite' };\n",
        },
        says: [
            `${part}: line 2 moves iterations ${forever}`,
            `${part}: line 3 moves setInterval ${forever}`,
            `${part}: line 4 moves requestAnimationFrame ${forever}`,
            `${part}: line 6 moves infinite ${forever}`,
        ],
    },
    {
        rule: 'D-09',
        breaks: 'a count or a time so long that the movement has no end in sight',
        patch: {
            [sheet]:
                '.a {\n    animation: turn 1s linear 99999;\n}\n.b {\n    -webkit-animation: turn 99999s;\n}\n.c {\n    animation-duration: 600s;\n}\n.gf {\n    animation: gfill 1s steps(5) infinite;\n}\n.d {\n    animation: turn 0.4s cubic-bezier(0, 0, 1, 1) 2;\n}\n',
        },
        says: [
            `${sheet}: line 2 moves turn ${forever}`,
            `${sheet}: line 5 moves turn ${forever}`,
            `${sheet}: line 8 moves 600s ${forever}`,
        ],
    },
    {
        rule: 'D-09',
        breaks: 'a huge count, a very long time and a timer that sets itself again in the code of the window',
        patch: {
            [part]:
                "export function turn(part: Element, iterations: number): void {\n    part.animate([], { duration: 900_000, iterations: 1e9 });\n    part.animate([], { duration: 200, iterations });\n    setTimeout(() => turn(part, 1), 16);\n}\nexport const once = (then: () => void) => setTimeout(then, 16);\nexport const style = { animation: 'spin 1s 5000' };\n",
        },
        says: [
            `${part}: line 2 moves duration ${forever}`,
            `${part}: line 2 moves iterations ${forever}`,
            `${part}: line 3 moves iterations ${forever}`,
            `${part}: line 4 moves a timer that sets itself again ${forever}`,
            `${part}: line 7 moves animation ${forever}`,
        ],
    },
    {
        rule: 'D-09',
        breaks: 'a name of the list its file no longer moves',
        patch: { [sheet]: '.ghost {\n    color: red;\n}\n' },
        says: [`${sheet}: moves no gfill, which still.ts lets it: take the name off the list`],
    },
];
