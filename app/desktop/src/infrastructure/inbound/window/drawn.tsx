import type {
    Aside,
    Block,
    Part,
    Switch as SwitchOf,
    Tile,
    Twig,
} from '@spwn/core/extension/display';
import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Chip,
    Code,
    List,
    Notice,
    Section,
    Switch,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Files, Shares, Tiles } from '../../../../../../ui/components/package/src/index.ts';
import { celled, Pressed } from './cells.tsx';
import type { Hands } from './cells.tsx';
import { amounted, barred, called, coloured, figured, keyed, united } from './formed.ts';
import { Icon } from './icons.tsx';

/** What a body is drawn with: the hands of its page, and the instant it was read at, which every age is counted from. */
export type Drawing = { readonly hands: Hands; readonly read: string | undefined };

// invariant: a tile is formed here from what it reads: a number becomes its figure and what is said beside it, or
// invariant: the number in one piece when a line is said under it; what the engine said in its own words is passed
// invariant: as it was said. Its series becomes bars in its measure's colour.
/** A tile, as its component takes it. */
export function tiled(tile: Tile): Parameters<typeof Tiles>[0]['tiles'][number] {
    const said =
        tile.reads.kind === 'amount'
            ? { figure: figured(tile.reads.amount), unit: united(tile.reads.amount) }
            : { figure: tile.reads.figure, unit: tile.reads.words };
    const whole =
        tile.reads.kind === 'amount' && tile.line !== ''
            ? { figure: amounted(tile.reads.amount), unit: '' }
            : said;
    return {
        ...whole,
        line: tile.line,
        series: tile.series === undefined ? undefined : barred(tile.series),
        title: tile.title,
        ...(tile.series === undefined ? {} : { colour: coloured(tile.series.measure) }),
    };
}

/** What is said at the end of a title, drawn. */
export function beside(aside: Aside | undefined): ReactNode {
    if (aside === undefined) {
        return undefined;
    }
    return aside.kind === 'badge' ? (
        <Badge text={aside.text} tone={aside.tone} />
    ) : (
        <span className="ui-dim">{aside.text}</span>
    );
}

/** What a press on a thing that opens a page does: it opens that page. */
export function opening(page: string | undefined, hands: Hands): { readonly press?: () => void } {
    return page === undefined
        ? {}
        : {
              press: () => {
                  hands.act({ kind: 'open', label: '', page, weight: 'plain' });
              },
          };
}

// invariant: a switch turns nothing itself: a press makes the button its document declares, and the window draws
// invariant: what is read back.
/** A switch, of a setting or at the end of a card, named for a reader by the label of what it turns. */
export function switched(label: string, drawn: SwitchOf, hands: Hands): ReactElement {
    return (
        <Switch
            busy={hands.pending.includes(called(drawn.press))}
            label={label}
            on={drawn.on}
            press={() => {
                hands.act(drawn.press);
            }}
            {...(drawn.press.kind === 'call' && drawn.press.waits !== undefined
                ? { waits: drawn.press.waits }
                : {})}
        />
    );
}

/** A file as it is written, under its title. */
export function Coded({
    block,
}: {
    readonly block: Extract<Block, { readonly kind: 'code' }>;
}): ReactElement {
    return (
        <Section aside={beside(block.aside)} title={block.title}>
            <Code lines={block.lines.map((line) => keyed(line))} />
        </Section>
    );
}

/** A list under its title, each item drawn with what is read of it. */
export function Itemized({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'list' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Section aside={beside(block.aside)} title={block.title}>
            <List
                items={block.items.map((item, at) => ({
                    key: `${at}:${item.label}`,
                    label: item.label,
                    tone: item.tone,
                    ...(item.value === undefined ? {} : { value: celled(item.value, drawing) }),
                }))}
            />
        </Section>
    );
}

/** A notice, with the button that answers it when it has one. */
export function Noticed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'notice' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Notice
            action={
                block.action === undefined ? undefined : (
                    <Pressed action={block.action} hands={drawing.hands} small />
                )
            }
            detail={block.detail}
            title={block.title}
            tone={block.tone}
        />
    );
}

// invariant: each share is drawn in the colour of its place, counted from one, and what is left says its label
// invariant: before its amount.
/** A whole cut in its shares, as its component takes it. */
export function apportioned(
    block: Extract<Block, { readonly kind: 'shares' }>,
): Parameters<typeof Shares>[0] {
    return {
        parts: block.parts.map((part, at) => ({
            colour: coloured(at + 1),
            label: part.label,
            text: amounted(part.amount),
            weight: part.amount.value,
        })),
        rest: {
            text: `${block.rest.label} ${amounted(block.rest.amount)}`,
            weight: block.rest.amount.value,
        },
    };
}

/** One part of a line of what a thing holds, drawn. */
export function parted(part: Part, at: number, hands: Hands): ReactElement {
    return part.kind === 'word' ? (
        <span className="ui-dim" key={`${at}:${part.text}`}>
            {part.text}
        </span>
    ) : (
        <Chip
            key={`${at}:${part.label}`}
            label={part.label}
            quiet={part.quiet}
            {...opening(part.opens, hands)}
            {...(part.quiet ? {} : { mark: <Icon name={part.mark} /> })}
        />
    );
}

function folded(unfolded: boolean): string {
    return unfolded ? 'down' : 'forward';
}

function sourced(deep: Twig['deep']): string | undefined {
    return deep === 0 ? 'folder' : undefined;
}

// invariant: a row of a tree of files is pressed for what it is: a folder, a row that says whether it is unfolded at
// invariant: any depth, folds or unfolds, which is asked of the page; a source or a file opens its own page.
/** A row of a tree of files, as its component takes it. */
export function twigged(twig: Twig, hands: Hands): Parameters<typeof Files>[0]['rows'][number] {
    const folder = twig.unfolded !== undefined;
    const name = folder ? folded(twig.unfolded) : sourced(twig.deep);
    return {
        current: twig.current,
        deep: twig.deep,
        key: twig.id,
        label: twig.label,
        press: () => {
            if (folder) {
                hands.pick('unfolded', twig.unfolded ? '' : twig.id);
            } else if (twig.page !== undefined) {
                hands.act({ kind: 'open', label: '', page: twig.page, weight: 'plain' });
            }
        },
        ...(name === undefined ? {} : { mark: <Icon name={name} /> }),
        ...(twig.small === undefined ? {} : { small: twig.small }),
        ...(twig.note === undefined
            ? {}
            : { note: { text: amounted(twig.note.amount), urgent: twig.note.urgent } }),
    };
}
