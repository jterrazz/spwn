import type { ReactElement } from 'react';

import type { CreationDefaults, Job } from '../../../../application/fleet/gateway.ts';
import type { Image, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { gb, plural } from '../../../../application/fleet/said.ts';
import { unlisted } from '../../../../application/fleet/setup.ts';
import { shortName } from '../pages/library/title.ts';

type Step = {
    readonly does: string;
    readonly detail?: string;
    readonly named?: true;
    readonly later?: true;
};

// value: a size as the engine takes it, "4G", said as the window says every size.
function sized(value: string | undefined, of: string): readonly string[] {
    if (value === undefined) {
        return [];
    }
    const whole = /^(?<count>[0-9]+)G$/u.exec(value)?.groups?.count;
    return [`${whole === undefined ? value : gb(Number(whole))} ${of}`];
}

function download(name: string | undefined, image: Image | undefined): readonly Step[] {
    const known = image && servedOf(image.size);
    // invariant: a size nobody read is left out, never said unknown.
    const detail = known === undefined ? {} : { detail: gb(known) };
    if (image === undefined) {
        return [{ does: `Download ${name ?? 'the system'} if it is missing` }];
    }
    if (image.state === 'fetching') {
        return [{ does: `Finish downloading ${image.name}` }];
    }
    return image.state === 'absent' ? [{ does: `Download ${image.name}`, ...detail }] : [];
}

type Told = {
    readonly count: number;
    readonly device: string;
    readonly images: readonly Image[] | undefined;
    readonly job: Job | null | undefined;
    readonly library: readonly LibraryEntry[];
    readonly values: CreationDefaults;
};

// value: a tool by the title the Library gives it, by its own name when there is none.
const tool = (
    { name, version }: Job['tools'][number],
    library: readonly LibraryEntry[],
): string => {
    const short = name.replace('@spwn/', '');
    const title = library.find((one) => one.kind === 'plugin' && shortName(one) === short)?.title;
    return [title ?? short, version].filter(Boolean).join(' ');
};

function after({ count, job, library }: Told): readonly Step[] {
    const one = count === 1;
    if (!job) {
        return job === null ? [{ does: `Leave ${one ? 'it' : 'them'} stopped` }] : [];
    }
    const bundles = unlisted(job);
    const rest: readonly Step[] = [
        {
            does: `Install ${plural(job.tools.length, 'tool')}`,
            detail: job.tools.map((each) => tool(each, library)).join(' · '),
            named: true,
        },
        ...bundles.map((name) => ({
            does: `Install ${name.replace('@spwn/', '')}`,
            detail: 'Spwn can’t list what’s inside yet',
        })),
        { does: 'Check that everything is in place' },
    ];
    return [
        { does: one ? 'Start it' : 'Start them' },
        ...(bundles.length > 0 ? rest.map((step) => ({ ...step, later: true as const })) : rest),
    ];
}

export function stepsOf(told: Told): readonly Step[] {
    const { count, device, images, values } = told;
    const image = images?.find((one) => one.name === values.image);
    const fetched = download(values.image, image);
    const cpus = values.cpus === undefined ? [] : [plural(Number(values.cpus), 'CPU')];
    const size = [...cpus, ...sized(values.memory, 'memory'), ...sized(values.disk, 'disk')];
    const from = fetched.length === 0 && values.image !== undefined ? [values.image] : [];
    return [
        ...fetched,
        {
            does: `Create ${count === 1 ? 'this computer' : `these ${String(count)} computers`} on ${device}`,
            detail: [...from, ...(size.length > 0 ? size : ['default size'])].join(' · '),
        },
        ...after(told),
    ];
}

export function Steps({
    label,
    steps,
}: {
    readonly label?: string;
    readonly steps: readonly Step[];
}): ReactElement {
    return (
        <ol
            aria-label={label}
            className={label === undefined ? 'conseq job-steps' : 'conseq job-steps reviewed-after'}
        >
            {steps.map(({ detail, does, named }) => (
                <li key={does}>
                    <span>{does}</span>
                    {detail === undefined ? null : <span data-named={named}>{detail}</span>}
                </li>
            ))}
        </ol>
    );
}
