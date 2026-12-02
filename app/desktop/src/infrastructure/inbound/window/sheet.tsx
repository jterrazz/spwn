import type { Question } from '@spwn/core/extension/display';
import { useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Field, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Confirmed } from '../../../application/gateway/engine.ts';
import type { Calling } from './desk.ts';
import { called } from './formed.ts';

// invariant: the sheet collects what the call asks and nothing else: a yes, or the name typed. It does not judge
// invariant: the name: the engine holds it against the one it knows, and refuses in its own sentence. Leaving the
// invariant: sheet answers nothing, and the call is not made. Its words are the question the declaration of the
// invariant: call writes; a call that asks with none declared is asked by its button's label alone. A call made on a
// invariant: thing named says that thing first, the target the call carries and the one thing it is made on, so a
// invariant: yes is never given to a sheet that does not say what it acts on.
function Asked({
    action,
    answer,
    question,
}: {
    readonly action: Calling;
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly question: Question | undefined;
}): ReactElement | undefined {
    const [typed, type] = useState('');
    if (action.asks.kind === 'none') {
        return undefined;
    }
    const named = action.asks.kind === 'name';
    const asked = question === undefined ? '' : `${question.detail} Lost: ${question.loses}`;
    const detail = action.target === undefined ? asked : `On ${action.target}. ${asked}`.trim();
    const leave = (): void => {
        answer(undefined);
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label="Cancel" press={leave} small={false} weight="plain" />
                    <Button
                        filled={action.weight === 'danger'}
                        label={action.label}
                        off={named && typed === ''}
                        press={() => {
                            answer(named ? { kind: 'name', name: typed } : { kind: 'yes' });
                        }}
                        small={false}
                        weight={action.weight === 'danger' ? 'danger' : 'primary'}
                    />
                </>
            }
            detail={detail}
            leave={leave}
            title={question?.title ?? `${action.label}?`}
            {...(named
                ? {
                      field: (
                          <Field
                              hint={action.target ?? ''}
                              label={
                                  action.target === undefined
                                      ? `The ${action.asks.input}`
                                      : 'The name, typed to confirm'
                              }
                              text={typed}
                              type={type}
                          />
                      ),
                  }
                : {})}
        />
    );
}

/**
 * The sheet of the call held `asking` to be confirmed, when one is: what is asked, what it costs, and the two
 * answers. Each call asked is a sheet of its own, so nothing typed for one is kept for the next.
 */
export function Confirming({
    answer,
    asking,
    question,
}: {
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly asking: Calling | undefined;
    readonly question: (call: string) => Question | undefined;
}): ReactElement | undefined {
    return asking === undefined ? undefined : (
        <Asked
            action={asking}
            answer={answer}
            key={called(asking)}
            question={question(asking.call)}
        />
    );
}
