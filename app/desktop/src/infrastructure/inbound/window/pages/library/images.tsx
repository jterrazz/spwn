import { Dot, Section } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { leftName } from '../../../../../application/fleet/erased.ts';
import type { Call, Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { fresh } from '../../parts/fresh.ts';
import { usePage } from '../../shell/context.tsx';
import { Head } from './head.tsx';
import { Stated } from './stated.tsx';

// invariant: an image is up to date, older than the one out, fetched, or absent; one nothing uses says so, and only
// when the source serves what uses it.
export function stateOf(image: Image): readonly [Tone, string] {
    switch (image.state) {
        case 'older': {
            return ['warn', 'Out of date'];
        }
        case 'fetching': {
            return ['busy', 'Fetching…'];
        }
        case 'interrupted': {
            return ['warn', 'Interrupted'];
        }
        case 'absent': {
            return ['off', 'Not on this device'];
        }
        default: {
            return servedOf(image.usedBy)?.length === 0
                ? ['off', 'Nothing uses it']
                : ['ok', 'On this device'];
        }
    }
}

const SYSTEMS: Readonly<Record<string, string>> = { darwin: 'macOS', linux: 'Linux' };

// value: the image that something left was meant for, by the name of what was left.
const meant = (name: string): string => name.replace(/^(?:build|next)-/u, '');

// value: even a local image can lack a declared system. What an interrupted build or update left has its image's, or
// value: none to say.
export function systemOf(
    image: Image,
    images: readonly Image[] = [],
): { readonly known: boolean; readonly said: string } {
    const left = image.state === 'interrupted';
    const system =
        image.system === '' && left
            ? (images.find((one) => one.name === meant(image.name))?.system ?? '')
            : image.system;
    return system === ''
        ? { known: false, said: left ? '' : 'Unknown' }
        : { known: true, said: SYSTEMS[system] ?? system };
}

// value: what a row acts through: the act it asks, the list read once more, and the page's own list asked again.
type Acting = {
    readonly act: (call: Call) => void;
    readonly follow: Follow<readonly Image[]>;
    readonly renew: () => void;
};

type WayOut = { readonly call: Call; readonly verb: string; readonly words?: string };

// value: an act on the image of a row, which says when the engine cannot tell who made it.
const on = (name: string, image: Image): Call => ({
    inputs: { image: image.name },
    name,
    ...(image.unproved && { unproved: true }),
});

// invariant: what an interrupted build or update left has the button its own `repair` names: the deletion of that name
// alone, or the update that finishes its whole copy, which is never deleted. A repair that names another image, or
// neither act, has none. A guest whose maker is unknown is never put in place: its own deletion is its one way out.
export function wayOutOf(image: Image): undefined | WayOut {
    if (image.state === 'older') {
        return { call: on('images.update', image), verb: 'Update…' };
    }
    const deletion = {
        call: on('images.delete', image),
        verb: 'Delete…',
        words: 'Check that nothing of yours is in it, then delete it. Your images and machines stay.',
    };
    if (image.state === 'interrupted' && image.unproved) {
        return deletion;
    }
    const named = /`\S+ images (?<act>delete|update) (?<name>[^\s`]+)/u.exec(
        image.repair ?? '',
    )?.groups;
    if (named?.act === 'update' && named.name === image.name.replace(/^next-/u, '')) {
        return {
            call: { inputs: { image: named.name }, name: 'images.update' },
            verb: 'Finish…',
            words: 'The new copy is whole. Finish puts it in place.',
        };
    }
    return named?.act === 'delete' && named.name === image.name ? deletion : undefined;
}

// value: what is said under a row, if anything: that its maker is unknown, before any press; and the way out of what was
// value: left, in words with the button beside them, its command under details, or the engine's own sentence when no
// value: button of the window does it.
function Under({
    image: { repair, unproved },
    words,
}: {
    readonly image: Image;
    readonly words: string | undefined;
}): null | ReactElement {
    const said = [
        ...(unproved ? ['Spwn cannot tell whether it made this one.'] : []),
        ...(repair === undefined ? [] : [words ?? repair.replaceAll('`', '')]),
    ];
    const command = words === undefined ? undefined : repair?.split('`')[1];
    return said.length === 0 ? null : (
        <tr>
            <td className="t3 way" colSpan={6}>
                {said.join(' ')}
                {command === undefined ? null : (
                    <details>
                        <summary>Details</summary>
                        <span className="mono">{command}</span>
                    </details>
                )}
            </td>
        </tr>
    );
}

// invariant: a row that offers a deletion is read again at the press, for a copy can be whole since: the question opens
// invariant: only on the row as it was drawn, and otherwise the list shows what it became.
function useDeletion(
    { act, follow, renew }: Acting,
    image: Image,
): readonly [checking: boolean, press: (call: Call) => void] {
    const { announce } = usePage();
    const [checking, check] = useState(false);
    const stop = useRef<() => void>(undefined);
    useEffect(
        () => () => {
            stop.current?.();
        },
        [],
    );
    return [
        checking,
        (call) => {
            stop.current?.();
            check(true);
            stop.current = fresh(follow, (read) => {
                check(false);
                const now =
                    read.kind === 'read'
                        ? read.value.find((one) => one.name === image.name)
                        : undefined;
                if (JSON.stringify(now) === JSON.stringify(image)) {
                    act(call);
                    return;
                }
                announce(
                    read.kind === 'read'
                        ? `${leftName(image.name)} changed since it was listed.`
                        : 'The images could not be read again. Nothing was deleted.',
                );
                renew();
            });
        },
    ];
}

function ImageRow({
    acting,
    image,
    images,
}: {
    readonly acting: Acting;
    readonly image: Image;
    readonly images: readonly Image[];
}): ReactElement {
    const [checking, press] = useDeletion(acting, image);
    const [tone, word] = stateOf(image);
    const size = servedOf(image.size);
    const used = servedOf(image.usedBy);
    const system = systemOf(image, images);
    const way = wayOutOf(image);
    return (
        <>
            <tr>
                {image.state === 'interrupted' && image.name !== leftName(image.name) ? (
                    <td className="way">{leftName(image.name)}</td>
                ) : (
                    <td className="mono">{image.name}</td>
                )}
                <td>{system.known ? system.said : <span className="t3">{system.said}</span>}</td>
                <td>
                    <span className="st">
                        <Dot tone={tone} />
                        {word}
                    </span>
                </td>
                <td className="num">
                    {size === undefined ? <span className="nil t3">—</span> : gb(size)}
                </td>
                <td>{used === undefined || used.length === 0 ? '—' : used.join(', ')}</td>
                <td className="n1">
                    {way === undefined ? null : (
                        <button
                            aria-busy={checking}
                            className="btn sm"
                            disabled={checking}
                            onClick={() => {
                                (way.call.name === 'images.delete' ? press : acting.act)(way.call);
                            }}
                            type="button"
                        >
                            {way.verb}
                        </button>
                    )}
                </td>
            </tr>
            <Under image={image} words={way?.words} />
        </>
    );
}

function Listed({
    acting,
    images,
}: {
    readonly acting: Acting;
    readonly images: readonly Image[];
}): ReactElement {
    return (
        <Section title="System images">
            <div className="tscroll">
                <table className="tbl">
                    <thead>
                        <tr>
                            <th>Image</th>
                            <th>System</th>
                            <th>State</th>
                            <th className="n1 r">Size</th>
                            <th>Used by</th>
                            <th className="n1" />
                        </tr>
                    </thead>
                    <tbody>
                        {images.map((image) => (
                            <ImageRow
                                acting={acting}
                                image={image}
                                images={images}
                                key={image.name}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        </Section>
    );
}

export function Images({
    images,
    now,
    open,
    ...acting
}: Acting & {
    readonly images: Read<readonly Image[]>;
    readonly now: number;
    readonly open: (route: Route) => void;
}): ReactElement {
    const live = useNow();
    const aged = images.kind === 'read' && !images.kept ? agedOf(images, live) : undefined;
    return (
        <>
            <Head open={open} tab="images" />
            <Stated label="Reading the System images" now={now} read={images}>
                {(listed) => <Listed acting={acting} images={listed} />}
            </Stated>
            {aged === undefined ? null : <p className="mono t3 aged">{aged}</p>}
        </>
    );
}
