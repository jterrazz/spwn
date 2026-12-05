import type { Question } from '@spwn/core/extension/display';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';

import { Button, Choose, Field, Sheet } from '../../../../../../ui/components/package/src/index.ts';
import type { Choice, Choices, Confirmed } from '../../../application/gateway/engine.ts';
import type { Calling } from './desk.ts';
import { Output } from './ended.tsx';
import { called } from './formed.ts';
import { phased } from './plan.tsx';
import type { Asking, Phase } from './plan.tsx';
import type { Planning } from './planned.ts';
import type { Commanding } from './reached.ts';
import type { Retyped } from './retyped.ts';
import { filled } from './typed.ts';
import type { Typed } from './typed.ts';

// value: what a field that is chosen says while the engine has not listed its choices, and once it could not.
const LISTING = 'Reading what the engine lists…';
const UNLISTED = 'Not read: the engine did not list them.';

// invariant: a field that is chosen is picked of what the engine lists for its call and input, asked once as the
// invariant: sheet opens and hung up as it closes; while nothing is listed, or nothing could be, it is closed and says
// invariant: so, and the sheet cannot be made (plan amendment 140 (a), QA-REAL part 3's R1).
function Chosen({
    call,
    choices,
    field,
    picked,
    pick,
    refused,
}: {
    readonly call: string;
    readonly choices: Choices | undefined;
    readonly field: Typed;
    readonly pick: (value: string) => void;
    readonly picked: string;
    readonly refused: string | undefined;
}): ReactElement {
    const [listed, list] = useState<'listing' | 'unlisted' | readonly Choice[]>('listing');
    useEffect(() => {
        const hang = choices?.(call, field.input, (heard) => {
            list(heard ?? 'unlisted');
        });
        if (hang === undefined) {
            list('unlisted');
        }
        return hang;
    }, [call, choices, field.input]);
    const options = typeof listed === 'string' ? [] : listed;
    const empty = listed === 'listing' ? LISTING : UNLISTED;
    return (
        <Choose
            caption={field.label}
            hint={options.length === 0 ? empty : field.hint}
            label={field.label}
            options={options}
            pick={pick}
            picked={picked}
            {...(refused === undefined ? {} : { refused })}
        />
    );
}

// invariant: a sheet asked again after a refusal says the refusal under the field it names, or after its fields
// invariant: when it names none of them; nothing else is drawn red (plan amendment 135, N6).
function Fields({
    call,
    choices,
    fields,
    retyped,
    type,
    values,
}: {
    readonly call: string;
    readonly choices: Choices | undefined;
    readonly fields: readonly Typed[];
    readonly retyped: Retyped | undefined;
    readonly type: (values: Readonly<Record<string, string>>) => void;
    readonly values: Readonly<Record<string, string>>;
}): ReactElement {
    const named = fields.some((each) => each.input === retyped?.field);
    return (
        <>
            {fields.map((each) =>
                each.chosen === true ? (
                    <Chosen
                        call={call}
                        choices={choices}
                        field={each}
                        key={each.input}
                        pick={(value) => {
                            type({ ...values, [each.input]: value });
                        }}
                        picked={values[each.input] ?? ''}
                        refused={retyped?.field === each.input ? retyped.why : undefined}
                    />
                ) : (
                    <Field
                        caption={each.label}
                        hint={each.hint}
                        key={each.input}
                        label={each.label}
                        {...(retyped?.field === each.input ? { refused: retyped.why } : {})}
                        text={values[each.input] ?? ''}
                        type={(text) => {
                            type({ ...values, [each.input]: text });
                        }}
                    />
                ),
            )}
            {retyped === undefined || named ? undefined : (
                <span className="ui-refused" role="alert">
                    {retyped.why}
                </span>
            )}
        </>
    );
}

// value: what a sheet says under its title: what it is made on, or the plan it shows, then what the call does and
// value: what it loses.
function detailOf(action: Calling, question: Question | undefined, phase: Phase): string {
    const asked = question === undefined ? '' : `${question.detail} Lost: ${question.loses}`;
    const first = phase.first ?? (action.target === undefined ? '' : `On ${action.target}.`);
    return `${first} ${asked}`.trim();
}

// invariant: the sheet collects what the call asks and nothing else: a yes, or the name typed, and what its call asks
// invariant: beside it, each field under its label, all filled before it is made. It does not judge
// invariant: the name: the engine holds it against the one it knows, and refuses in its own sentence. Leaving the
// invariant: sheet answers nothing, and the call is not made. Its words are the question the declaration of the
// invariant: call writes; a call that asks with none declared is asked by its button's label alone. A call made on a
// invariant: thing named says that thing first, the target the call carries and the one thing it is made on, so a
// invariant: yes is never given to a sheet that does not say what it acts on. Asked again after a refusal, it starts
// invariant: from what was typed in it. A call whose plan is shown first asks by its phases (`plan.tsx`).
function Asked(
    props: Asking & {
        readonly choices: Choices | undefined;
        readonly question: Question | undefined;
    },
): ReactElement | undefined {
    const { action, answer, choices, question, retyped } = props;
    const [values, type] = useState<Readonly<Record<string, string>>>(retyped?.values ?? {});
    if (action.asks.kind === 'none') {
        return undefined;
    }
    const phase = phased(props);
    const leave = (): void => {
        answer(undefined);
    };
    const drawn = { retyped: phase.refused, type, values };
    return (
        <Sheet
            actions={
                <>
                    <Button label="Cancel" press={leave} small={false} weight="plain" />
                    <Button
                        busy={phase.busy}
                        filled={action.weight === 'danger'}
                        label={phase.label}
                        off={phase.busy || !filled(phase.fields, values)}
                        press={() => {
                            phase.press(values);
                        }}
                        small={false}
                        weight={action.weight === 'danger' ? 'danger' : 'primary'}
                    />
                </>
            }
            detail={detailOf(action, question, phase)}
            leave={leave}
            title={question?.title ?? `${action.label}?`}
            {...(phase.fields.length > 0 || phase.above !== undefined
                ? {
                      field: (
                          <>
                              {phase.above}
                              <Fields
                                  call={action.call}
                                  choices={choices}
                                  fields={phase.fields}
                                  {...drawn}
                              />
                          </>
                      ),
                  }
                : {})}
        />
    );
}

// invariant: the sheet asks one command of one machine and runs nothing until Run is pressed: what is typed is cut
// invariant: into its words, never read by a shell of this Mac, and what it wrote is shown under it with its exit.
// invariant: Run is closed while one runs and while nothing is typed; Close leaves the sheet.
function Running({
    command,
    run,
}: {
    readonly command: Commanding;
    readonly run: (typed: string | undefined) => void;
}): ReactElement {
    const [typed, type] = useState(command.typed);
    const leave = (): void => {
        run(undefined);
    };
    return (
        <Sheet
            actions={
                <>
                    <Button label="Close" press={leave} small={false} weight="plain" />
                    <Button
                        busy={command.running}
                        label="Run"
                        off={command.running || typed.trim() === ''}
                        press={() => {
                            run(typed);
                        }}
                        small={false}
                        weight="primary"
                    />
                </>
            }
            detail={`On ${command.machine}, as its user. Its words are passed as typed, a space between two, quotes keeping one whole; no shell of this Mac reads them.`}
            field={
                <>
                    <Field
                        caption="The command"
                        hint="uname -a"
                        label="The command"
                        text={typed}
                        type={type}
                    />
                    <Output ran={command.ran} says={command.running ? command.says : undefined} />
                </>
            }
            leave={leave}
            title="Run a command"
        />
    );
}

/** The sheet of the command a machine is asked, when one is (plan amendment 140 (c)). */
export function Command({
    command,
    run,
}: {
    readonly command: Commanding | undefined;
    readonly run: (typed: string | undefined) => void;
}): ReactElement | undefined {
    return command === undefined ? undefined : (
        <Running command={command} key={command.machine} run={run} />
    );
}

/**
 * The sheet of the call held `asking` to be confirmed, when one is: what is asked, what it costs, and the two
 * answers; for a call whose plan is shown first, the plan read for the name typed, then the word. Each call asked is
 * a sheet of its own, so nothing typed for one is kept for the next.
 */
export function Confirming({
    answer,
    asking,
    choices,
    plan,
    planning,
    question,
    retyped,
}: {
    readonly answer: (confirmed: Confirmed | undefined) => void;
    readonly asking: Calling | undefined;
    readonly choices?: Choices | undefined;
    readonly plan?: ((name: string) => void) | undefined;
    readonly planning?: Planning | undefined;
    readonly question: (call: string) => Question | undefined;
    readonly retyped?: Retyped | undefined;
}): ReactElement | undefined {
    return asking === undefined ? undefined : (
        <Asked
            action={asking}
            answer={answer}
            choices={choices}
            key={called(asking)}
            plan={plan}
            planning={planning}
            question={question(asking.call)}
            retyped={retyped}
        />
    );
}
