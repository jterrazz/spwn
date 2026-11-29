import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Briefs,
    Cards,
    Code,
    Facts,
    Field,
    Files,
    Head,
    Holds,
    Notice,
    Section,
    Split,
    Table,
    Tiles,
    Words,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Aside, Block, Panel } from '../../../application/page/document.ts';
import { celled, Pressed, rowed } from './cells.tsx';
import { beside, carded, parted, tiled, twigged } from './drawn.tsx';
import type { Drawing } from './drawn.tsx';
import { aged, called, ended, keyed } from './formed.ts';
import { Icon } from './icons.tsx';

//@@ drawn.tsx
import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Chip,
    Well,
} from '../../../../../../ui/components/package/src/index.ts';
import type { Cards, Files, Tiles } from '../../../../../../ui/components/package/src/index.ts';
import type {
    Aside,
    Card,
    Part,
    Preview,
    Tile,
    Twig,
} from '../../../application/page/document.ts';
import { marked } from './cells.tsx';
import type { Hands } from './cells.tsx';
import {
    amounted,
    barred,
    coloured,
    figured,
    previewed,
    said,
    united,
} from './formed.ts';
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

function opening(page: string | undefined, hands: Hands): { readonly press?: () => void } {
    return page === undefined
        ? {}
        : {
              press: () => {
                  hands.act({ kind: 'open', label: '', page, weight: 'plain' });
              },
          };
}

function welled(preview: Preview, at: string | undefined): ReactElement {
    const says = previewed(preview, at);
    return preview.kind === 'series' ? (
        <Well
            colour={coloured(preview.series.measure)}
            points={barred(preview.series)}
            says={says}
            screen={false}
        />
    ) : (
        <Well says={says} screen={preview.kind === 'screen'} />
    );
}

/** A card, as its component takes it. */
export function carded(
    card: Card,
    { hands, read: at }: Drawing,
): Parameters<typeof Cards>[0]['cards'][number] {
    return {
        bare: card.nested,
        key: card.label,
        label: card.label,
        line: card.line,
        mark: card.nested ? marked(card) : <Icon name={card.mark} />,
        ...opening(card.opens, hands),
        ...(card.badge === undefined
            ? {}
            : { badge: <Badge text={card.badge.text} tone={card.badge.tone} /> }),
        ...(card.figures === undefined
            ? {}
            : {
                  figures: card.figures.map((figure) => ({
                      text: said(figure.reads),
                      title: figure.title,
                  })),
              }),
        ...(card.preview === undefined ? {} : { preview: welled(card.preview, at) }),
        ...(card.trailing === undefined ? {} : { trailing: card.trailing }),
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

// invariant: a row of a tree of files is pressed for what it is: a folder folds or unfolds, which is asked of the
// invariant: page; a source or a file opens its own page.
/** A row of a tree of files, as its component takes it. */
export function twigged(twig: Twig, hands: Hands): Parameters<typeof Files>[0]['rows'][number] {
    const folder = twig.deep === 1;
    const names = [undefined, twig.unfolded === true ? 'down' : 'forward', undefined] as const;
    const name = twig.deep === 0 ? 'folder' : names[twig.deep];
    return {
        current: twig.current,
        deep: twig.deep,
        key: twig.id,
        label: twig.label,
        press: () => {
            if (folder) {
                hands.pick('unfolded', twig.unfolded === true ? '' : twig.id);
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

//@@ -
function Opened({
    drawing,
    panel,
}: {
    readonly drawing: Drawing;
    readonly panel: Panel;
}): ReactElement {
    return (
        <>
            <Head
                label={panel.label}
                mark={<Icon name={panel.mark} />}
                says={panel.says}
                {...(panel.badge === undefined
                    ? {}
                    : { badge: <Badge text={panel.badge.text} tone={panel.badge.tone} /> })}
                {...(panel.actions.length === 0
                    ? {}
                    : {
                          actions: panel.actions.map((action) => (
                              <Pressed
                                  action={action}
                                  hands={drawing.hands}
                                  key={called(action)}
                                  small={false}
                              />
                          )),
                      })}
            />
            <Blocks blocks={panel.blocks} drawing={drawing} />
        </>
    );
}

function Titled({
    block,
    children,
}: {
    readonly block: { readonly aside?: Aside; readonly title: string };
    readonly children: ReactNode;
}): ReactElement {
    return (
        <Section aside={beside(block.aside)} title={block.title}>
            {children}
        </Section>
    );
}

function Listed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'table' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Table
            aside={beside(block.aside)}
            columns={block.columns.map((label, at) => ({
                end: block.rows.some((cells) => ended(cells[at])),
                label,
            }))}
            none={block.none}
            rows={block.rows.map((cells, at) => rowed(cells, at, drawing))}
            title={block.title}
        />
    );
}

function Browsed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'browser' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Files
            field={
                <Field
                    hint={block.sought.label}
                    label={block.sought.label}
                    text={block.sought.text}
                    type={(text) => {
                        drawing.hands.pick('sought', text);
                    }}
                />
            }
            none={block.none}
            rows={block.rows.map((twig) => twigged(twig, drawing.hands))}
        >
            <Opened drawing={drawing} panel={block.beside} />
        </Files>
    );
}

function Stated({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'facts' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Titled block={block}>
            <Facts
                facts={block.facts.map((fact) => ({
                    label: fact.label,
                    value:
                        fact.value.kind === 'instant'
                            ? aged(fact.value.at, drawing.read)
                            : celled(fact.value, drawing),
                }))}
            />
        </Titled>
    );
}

function Held({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'holds' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Titled block={block}>
            <Holds
                rows={block.rows.map((row, at) => ({
                    key: `${at}:${row.label}`,
                    label: row.label,
                    parts: row.parts.map((part, place) => parted(part, place, drawing.hands)),
                }))}
            />
        </Titled>
    );
}

function Noticed({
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

// invariant: every kind of block has its component, and the list is closed: a kind added to a document and not
// invariant: drawn here does not compile.
function Drawn({
    block,
    drawing,
}: {
    readonly block: Block;
    readonly drawing: Drawing;
}): ReactElement {
    switch (block.kind) {
        case 'briefs': {
            return <Briefs briefs={block.briefs} none={block.none} />;
        }
        case 'browser': {
            return <Browsed block={block} drawing={drawing} />;
        }
        case 'cards': {
            return (
                <Titled block={block}>
                    <Cards
                        across={block.across}
                        cards={block.cards.map((card) => carded(card, drawing))}
                    />
                </Titled>
            );
        }
        case 'code': {
            return (
                <Titled block={block}>
                    <Code lines={block.lines.map((line) => keyed(line))} />
                </Titled>
            );
        }
        case 'facts': {
            return <Stated block={block} drawing={drawing} />;
        }
        case 'holds': {
            return <Held block={block} drawing={drawing} />;
        }
        case 'notice': {
            return <Noticed block={block} drawing={drawing} />;
        }
        case 'split': {
            return (
                <Split
                    main={<Blocks blocks={block.main} drawing={drawing} />}
                    side={<Blocks blocks={block.side} drawing={drawing} />}
                />
            );
        }
        case 'table': {
            return <Listed block={block} drawing={drawing} />;
        }
        case 'tiles': {
            return <Tiles tiles={block.tiles.map((tile) => tiled(tile))} />;
        }
        case 'words': {
            return (
                <Titled block={block}>
                    <Words text={block.text} />
                </Titled>
            );
        }
    }
}

/** The blocks of a body, in their order, each drawn by its component. */
export function Blocks({
    blocks,
    drawing,
}: {
    readonly blocks: readonly Block[];
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <>
            {blocks.map((block, at) => (
                <Drawn
                    block={block}
                    drawing={drawing}
                    key={`${at}:${block.kind}:${'title' in block ? block.title : ''}`}
                />
            ))}
        </>
    );
}
