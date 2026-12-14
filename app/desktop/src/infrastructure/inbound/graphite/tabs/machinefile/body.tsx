import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { AreaOf } from './area.tsx';
import { RingLine } from './line.tsx';
import type { Pressed, Unfolded } from './pressed.ts';
import type { Seen } from './seen.ts';

function Technical({
    library,
    pressed,
    technical,
    unfolded,
}: {
    readonly library: string | undefined;
    readonly pressed: Pressed;
    readonly technical: readonly string[];
    readonly unfolded: Unfolded;
}): ReactElement {
    return (
        <>
            <button
                aria-expanded={unfolded.detail}
                className="disc"
                onClick={() => {
                    unfolded.toggle('detail');
                }}
                type="button"
            >
                {`${unfolded.detail ? 'Hide' : 'Show'} the technical detail`}
            </button>
            {unfolded.detail ? (
                <Section
                    {...(library === undefined
                        ? {}
                        : {
                              action: (
                                  <button
                                      className="btn sm"
                                      onClick={() => {
                                          pressed.go(`library/${library}`);
                                      }}
                                      type="button"
                                  >
                                      Open its Machinefile
                                  </button>
                              ),
                          })}
                    title="Technical detail"
                >
                    <pre className="code">{technical.join('\n')}</pre>
                </Section>
            ) : null}
        </>
    );
}

// value: the Machinefile tab (F6 A): the ring line, every area with its failing settings open and its passing ones
// value: folded, the programs installed by hand, and the technical detail (demo v9, p-machine.js `mMachinefile`).
export function MachinefileBody({
    pressed,
    seen,
    unfolded,
}: {
    readonly pressed: Pressed;
    readonly seen: Seen;
    readonly unfolded: Unfolded;
}): ReactElement {
    return (
        <>
            <RingLine pressed={pressed} seen={seen} />
            {seen.areas.map((area) => (
                <AreaOf
                    area={area}
                    key={area.title}
                    machine={seen.machine}
                    pressed={pressed}
                    unfolded={unfolded}
                />
            ))}
            {seen.technical === undefined ? null : (
                <Technical
                    library={seen.library}
                    pressed={pressed}
                    technical={seen.technical}
                    unfolded={unfolded}
                />
            )}
        </>
    );
}
