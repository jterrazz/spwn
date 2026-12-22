import { Dot, Section } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { leftName } from '../../../../../application/fleet/erased.ts';
import type { Call, Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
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

// value: even a local image can lack a declared system.
export function systemOf(image: Image): { readonly known: boolean; readonly said: string } {
    return image.system === ''
        ? { known: false, said: 'Unknown' }
        : { known: true, said: SYSTEMS[image.system] ?? image.system };
}

type WayOut = { readonly call: Call; readonly verb: string; readonly words?: string };

const update = (image: string): Call => ({ inputs: { image }, name: 'images.update' });

// invariant: what an interrupted build or update left has the button its own `repair` names: the deletion of that name
// alone, or the update that finishes a whole copy, which is never deleted. A repair that names neither has none.
export function wayOutOf(image: Image): undefined | WayOut {
    if (image.state === 'older') {
        return { call: update(image.name), verb: 'Update…' };
    }
    const named = /`\S+ images (?<act>delete|update) (?<name>[^\s`]+)/u.exec(
        image.repair ?? '',
    )?.groups;
    if (named?.act === 'update' && named.name !== undefined) {
        return {
            call: update(named.name),
            verb: 'Finish…',
            words: 'The new copy is whole. Finish puts it in place.',
        };
    }
    return named?.act === 'delete' && named.name === image.name
        ? {
              call: { inputs: { image: image.name }, name: 'images.delete' },
              verb: 'Delete…',
              words: 'Check that nothing of yours is in it, then delete it. Your images and machines stay.',
          }
        : undefined;
}

// value: the way out of what was left: in words with the button beside them, its command under details; the engine's
// value: own sentence when no button of the window does it.
function Repair({
    repair,
    words,
}: {
    readonly repair: string;
    readonly words: string | undefined;
}): ReactElement {
    const command = repair.split('`')[1];
    return (
        <tr>
            <td className="t3 way" colSpan={6}>
                {words ?? repair.replaceAll('`', '')}
                {words === undefined || command === undefined ? null : (
                    <details>
                        <summary>Details</summary>
                        <span className="mono">{command}</span>
                    </details>
                )}
            </td>
        </tr>
    );
}

function ImageRow({
    act,
    image,
}: {
    readonly image: Image;
    readonly act: (call: Call) => void;
}): ReactElement {
    const [tone, word] = stateOf(image);
    const size = servedOf(image.size);
    const used = servedOf(image.usedBy);
    const system = systemOf(image);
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
                            className="btn sm"
                            onClick={() => {
                                act(way.call);
                            }}
                            type="button"
                        >
                            {way.verb}
                        </button>
                    )}
                </td>
            </tr>
            {image.repair === undefined ? null : (
                <Repair repair={image.repair} words={way?.words} />
            )}
        </>
    );
}

function Listed({
    act,
    images,
}: {
    readonly images: readonly Image[];
    readonly act: (call: Call) => void;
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
                            <ImageRow act={act} image={image} key={image.name} />
                        ))}
                    </tbody>
                </table>
            </div>
        </Section>
    );
}

export function Images({
    act,
    images,
    now,
    open,
}: {
    readonly images: Read<readonly Image[]>;
    readonly now: number;
    readonly open: (route: Route) => void;
    readonly act: (call: Call) => void;
}): ReactElement {
    const live = useNow();
    const aged = images.kind === 'read' && !images.kept ? agedOf(images, live) : undefined;
    return (
        <>
            <Head open={open} tab="images" />
            <Stated label="Reading the System images" now={now} read={images}>
                {(listed) => <Listed act={act} images={listed} />}
            </Stated>
            {aged === undefined ? null : <p className="mono t3 aged">{aged}</p>}
        </>
    );
}
