import {
    Segments as Choices,
    EmptyState as Empty,
    TextField as Field,
    SwitchRow as Setting,
} from '@jterrazz/design/web';
import type { ReactElement, ReactNode } from 'react';

export { Keycap } from '@jterrazz/design/web';

type Toggle =
    | { readonly checked: boolean; readonly onChange: (checked: boolean) => void }
    | { readonly reason: string };

export function SwitchRow({
    state,
    title,
    detail,
    identifier,
}: {
    readonly state: Toggle;
    readonly title: string;
    readonly detail?: string | undefined;
    readonly identifier?: string;
}): ReactElement {
    return (
        <Setting
            className="setrow"
            detail={detail}
            onChange={(isOn) => {
                if ('onChange' in state) {
                    state.onChange(isOn);
                }
            }}
            state={'reason' in state ? { unknown: state.reason } : { isOn: state.checked }}
            testID={identifier}
            title={title}
        />
    );
}

export function TextField({
    label,
    value,
    onChange,
    problem,
    hint,
    placeholder,
    disabled = false,
}: {
    readonly label: string;
    readonly value: string;
    readonly onChange: (text: string) => void;
    readonly problem?: string;
    readonly hint?: string;
    readonly placeholder?: string;
    readonly disabled?: boolean;
}): ReactElement {
    return (
        <Field
            hint={hint}
            isDisabled={disabled}
            label={label}
            onChange={onChange}
            placeholder={placeholder}
            problem={problem}
            value={value}
        />
    );
}

export function Segments({
    label,
    items,
    selected,
    onSelect,
}: {
    readonly label: string;
    readonly items: readonly {
        readonly id: string;
        readonly label: string;
        readonly disabled?: boolean;
    }[];
    readonly selected: string;
    readonly onSelect: (id: string) => void;
}): ReactElement {
    return (
        <Choices
            accessibilityLabel={label}
            items={items.map((item) => ({
                isDisabled: item.disabled ?? false,
                label: item.label,
                value: item.id,
            }))}
            onChange={onSelect}
            value={selected}
        />
    );
}

export function EmptyState({
    title,
    description,
    action,
    icon,
}: {
    readonly title: string;
    readonly description: string;
    readonly action?: ReactNode;
    readonly icon?: ReactNode;
}): ReactElement {
    return <Empty action={action} detail={description} icon={icon} title={title} />;
}
