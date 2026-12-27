import ts from 'typescript';

import type { Rule } from '../rule.ts';
import { lineOf, nodesOf, productFiles, sourceOf } from '../syntax.ts';
import type { Tree } from '../tree.ts';

const windowed = 'apps/desktop/src';
const drawn = `${windowed}/infrastructure/inbound/window`;
const shared = 'packages/ui/components/package/src/graphite';

// value: the movements of the window that name no end of their own, each by its file and its name, with the state that
// ends it. A name joins this list with such a state or not at all.
const ends: Readonly<Record<string, string>> = {
    [`${drawn}/overlays/overlays.css tick`]:
        'a spawn that runs: its notice drops the ticks at the end',
    [`${drawn}/parts/aged.ts setInterval`]:
        'the seconds of an act that runs, and the minute a date is said by: it stops while the window is unseen',
    [`${drawn}/parts/computer.css waking`]: 'an act that runs on the computer its card draws',
    [`${drawn}/parts/number.tsx requestAnimationFrame`]:
        'a value that changed: it is counted to in 240 ms, and at once under reduced motion',
    [`${drawn}/parts/parts.css gfill`]: 'an act that runs: the ghost sleeps or looks at its end',
    [`${shared}/components.css pulse`]:
        'an act that runs, or macOS that asks: the dot takes the tone of what came of it',
};

const loops = new Set(['requestAnimationFrame', 'setInterval']);
const waits = new Set(['after', 'setTimeout']);

// value: the most times a movement repeats, and the seconds it may take in all, before it is one without an end.
const COUNT = 20;
const LASTS = 20;

const sentence = (file: string, line: number, name: string, why: string): string =>
    `${file}: line ${String(line)} moves ${name} ${why}`;

const forever =
    'without an end, so a window where nothing happens repaints: give it a count, or a name in still.ts with the state that ends it';
const smooth =
    'without an end at each refresh of the screen: draw it with steps(), a few images a second';

function walk(tree: Tree, folder: string): readonly string[] {
    return tree.files.list(folder).flatMap((entry) => {
        const path = `${folder}/${entry.name}`;
        return entry.folder ? walk(tree, path) : [path];
    });
}

// value: a style sheet with its comments blank, each line where it was.
const uncommented = (text: string): string =>
    text.replaceAll(/\/\*[\s\S]*?\*\//gu, (comment) => comment.replaceAll(/[^\n]/gu, ' '));

// value: what a movement says of its end: a count out of reach, or a time nobody waits for, has none.
function endless(words: string): boolean {
    if (/\binfinit[ey]\b/iu.test(words)) {
        return true;
    }
    const plain = words.replaceAll(/[\w-]*\([^)]*\)/gu, ' ');
    const count = Number(/(?<![\w.-])\d[\d.]*(?:e\d+)?(?![\w.%])/iu.exec(plain)?.[0] ?? 1);
    const times = [...plain.matchAll(/(?<![\w-])(?<value>[\d.]+(?:e\d+)?)(?<unit>m?s)\b/giu)].map(
        ({ groups }) => Number(groups?.value) / (groups?.unit?.toLowerCase() === 'ms' ? 1000 : 1),
    );
    return count > COUNT || Math.max(0, ...times) * count > LASTS;
}

function movement(file: string, line: number, words: string): readonly string[] {
    const names = words.split(/[\s,]+/u);
    const name = names.find((one) => Object.hasOwn(ends, `${file} ${one}`));
    if (name === undefined) {
        return [sentence(file, line, names[0] ?? '', forever)];
    }
    return file.startsWith(windowed) && !/\bstep(?:s\(|-end|-start)/u.test(words)
        ? [sentence(file, line, name, smooth)]
        : [];
}

// value: each movement a style sheet repeats without an end; a list of movements is read one by one, whatever the commas
// inside the parentheses of their timings.
function styled(tree: Tree, file: string): readonly string[] {
    const text = uncommented(tree.files.read(file) ?? '');
    return [
        ...text.matchAll(
            /(?<![\w-])(?:-webkit-)?animation(?:-duration|-iteration-count)?\s*:(?<value>[^;}]*)/giu,
        ),
    ].flatMap((one) => {
        const line = text.slice(0, one.index).split('\n').length;
        return (one.groups?.value ?? '')
            .split(/,(?![^(]*\))/u)
            .map((words) => words.trim())
            .filter(endless)
            .flatMap((words) => movement(file, line, words));
    });
}

// value: a wait that ends on the function it stands in: a timer that sets itself again, as an interval does.
function again(node: ts.Node): boolean {
    if (!ts.isCallExpression(node)) {
        return false;
    }
    const called = ts.isPropertyAccessExpression(node.expression)
        ? node.expression.name
        : node.expression;
    if (!ts.isIdentifier(called) || !waits.has(called.text)) {
        return false;
    }
    const names = new Set<string>();
    // value: a name holds the function the wait stands in only past that function: `const timer = setTimeout(…)` does not.
    let within = false;
    for (let at: ts.Node = node; !ts.isSourceFile(at); at = at.parent) {
        const named =
            ts.isFunctionDeclaration(at) || (ts.isVariableDeclaration(at) && within)
                ? at.name
                : undefined;
        within ||= ts.isFunctionLike(at);
        if (named && ts.isIdentifier(named)) {
            names.add(named.text);
        }
    }
    const reaches = (one: ts.Node): boolean =>
        (ts.isIdentifier(one) && names.has(one.text)) ||
        (ts.forEachChild(one, (child) => reaches(child) || undefined) ?? false);
    return node.arguments.some(reaches);
}

// value: a movement set in code by its style, the word `infinite` left to what reads every text.
const styles = (name: string, value: ts.Expression): boolean =>
    /^(?:webkitA|a)nimation/iu.test(name) &&
    ts.isStringLiteralLike(value) &&
    !/\binfinite\b/u.test(value.text) &&
    endless(value.text);

// value: a count or a time of a movement set in code: only a number written there is known to end.
function counted(node: ts.Node): string | undefined {
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === 'iterations') {
        return node.name.text;
    }
    if (!ts.isPropertyAssignment(node) || !ts.isIdentifier(node.name)) {
        return undefined;
    }
    const [name, value] = [node.name.text, node.initializer];
    const known = ts.isNumericLiteral(value) ? Number(value.text) : Number.NaN;
    const isEndless =
        (name === 'iterations' && !(known <= COUNT)) ||
        (name === 'duration' && known > LASTS * 1000) ||
        styles(name, value);
    return isEndless ? name : undefined;
}

// value: what a node moves without an end: a loop of frames or of a timer, a count without a bound, or the word itself.
function moved(node: ts.Node, file: string): string | undefined {
    if (ts.isIdentifier(node) && loops.has(node.text)) {
        return node.text;
    }
    const known =
        counted(node) ??
        (file.startsWith(`${drawn}/`) && again(node)
            ? 'a timer that sets itself again'
            : undefined);
    if (known !== undefined) {
        return known;
    }
    const text =
        ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddle(node) ||
        ts.isTemplateTail(node)
            ? node.text
            : '';
    return /\b(?:infinite|indefinite)\b/u.exec(text)?.[0];
}

function coded(tree: Tree, file: string): readonly string[] {
    return nodesOf(sourceOf(tree, file)).flatMap((node) => {
        const name = moved(node, file);
        return name === undefined || Object.hasOwn(ends, `${file} ${name}`)
            ? []
            : [sentence(file, lineOf(node), name, forever)];
    });
}

// value: the names of the list their own file no longer says, so that none is left to excuse a later one.
function unsaid(tree: Tree): readonly string[] {
    return Object.keys(ends).flatMap((entry) => {
        const [file = '', name = ''] = entry.split(' ');
        const text = tree.files.read(file);
        return text === undefined || text.includes(name)
            ? []
            : [`${file}: moves no ${name}, which still.ts lets it: take the name off the list`];
    });
}

// invariant: nothing moves in a window where nothing happens. A movement without an end is one of a short list, each tied
// to a state that ends, and is drawn a few images a second: one more would repaint the window at each refresh of the
// screen, on every page, for as long as it is in sight.
export const still: Rule = {
    check: (tree) => [
        ...[...walk(tree, windowed), ...walk(tree, shared)]
            .filter((file) => file.endsWith('.css'))
            .flatMap((file) => styled(tree, file)),
        ...productFiles(tree)
            .filter((file) => file.startsWith(`${windowed}/`))
            .flatMap((file) => coded(tree, file)),
        ...unsaid(tree),
    ],
    id: 'D-09',
    name: 'a window where nothing happens is still',
    protects:
        'an open window costs nothing while nothing happens: what moves without an end says which state ends it, and is drawn a few images a second',
};
