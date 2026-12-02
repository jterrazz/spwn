import { always, effect, fallback, label, link, oneOf, sometimes } from '../schema/shape.ts';
import type { Field, Limit, Presence, Role, Shape } from '../schema/shape.ts';
import { fieldsOf, list, text, whole } from './strict.ts';
import type { Value } from './strict.ts';

const shapeNames = ['Form', 'Limits', 'Words', 'Of', 'Noun', 'Says', 'Fields', 'Groups', 'Rules'];

const presences: readonly Presence[] = [always, sometimes, fallback, oneOf];

const roles: readonly Role[] = [label, link, effect];

function presenceOf(value: undefined | Value, at: string): Presence {
    const said = text(value, at);
    const known = presences.find((one) => one === said);
    if (known === undefined) {
        throw new Error(`json: ${at} holds ${JSON.stringify(said)}, which is no presence`);
    }
    return known;
}

function roleOf(value: undefined | Value, at: string): Role {
    const said = whole(value, at, true);
    const known = roles.find((one) => one === said);
    if (known === undefined) {
        throw new Error(`json: ${at} holds ${String(said)}, which is no role`);
    }
    return known;
}

function limitOf(value: Value, at: string): Limit {
    const one = fieldsOf(value, ['Rule', 'Says', 'Pattern', 'Min'], at);
    return {
        min: whole(one.get('Min'), `${at}.Min`, true),
        pattern: text(one.get('Pattern'), `${at}.Pattern`),
        rule: text(one.get('Rule'), `${at}.Rule`),
        says: text(one.get('Says'), `${at}.Says`),
    };
}

function fieldOf(value: Value, at: string): Field {
    const one = fieldsOf(
        value,
        ['Key', 'Shape', 'Presence', 'Default', 'Says', 'Role', 'Group'],
        at,
    );
    return {
        default: text(one.get('Default'), `${at}.Default`),
        group: text(one.get('Group'), `${at}.Group`),
        key: text(one.get('Key'), `${at}.Key`),
        presence: presenceOf(one.get('Presence'), `${at}.Presence`),
        role: roleOf(one.get('Role'), `${at}.Role`),
        says: text(one.get('Says'), `${at}.Says`),
        shape: shapeOf(one.get('Shape'), `${at}.Shape`),
    };
}

// invariant: a description read back holds the oracle's `schema.Shape` as Go writes it, every key strictly: a key it
// does not hold, a presence or a role it does not know, refuses it.
export function shapeOf(value: undefined | Value, at: string): Shape {
    const one = value === undefined ? new Map<string, Value>() : fieldsOf(value, shapeNames, at);
    const of = one.get('Of');
    return {
        fields: list(one.get('Fields'), `${at}.Fields`, fieldOf),
        form: text(one.get('Form'), `${at}.Form`),
        groups: list(one.get('Groups'), `${at}.Groups`, (item, inner) => {
            const group = fieldsOf(item, ['ID', 'Says', 'Arms'], inner);
            return {
                arms: list(group.get('Arms'), `${inner}.Arms`, text),
                id: text(group.get('ID'), `${inner}.ID`),
                says: text(group.get('Says'), `${inner}.Says`),
            };
        }),
        limits: list(one.get('Limits'), `${at}.Limits`, limitOf),
        noun: text(one.get('Noun'), `${at}.Noun`),
        of:
            of === undefined || (of.kind === 'scalar' && of.raw === 'null')
                ? null
                : shapeOf(of, `${at}.Of`),
        rules: list(one.get('Rules'), `${at}.Rules`, (item, inner) => {
            const rule = fieldsOf(item, ['ID', 'At'], inner);
            return {
                at: text(rule.get('At'), `${inner}.At`),
                id: text(rule.get('ID'), `${inner}.ID`),
            };
        }),
        says: text(one.get('Says'), `${at}.Says`),
        words: list(one.get('Words'), `${at}.Words`, (item, inner) => {
            const word = fieldsOf(item, ['Value', 'Says'], inner);
            return {
                says: text(word.get('Says'), `${inner}.Says`),
                value: text(word.get('Value'), `${inner}.Value`),
            };
        }),
    };
}
