import { brick, told, verb } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { confirmedByMark, namesLeftOut, usage, written } from '../command/usage.ts';
import { exit } from '../failure/failure.ts';

const ask = 'ask the person first';

function inputLines(meta: Meta): string {
    let lines = '';
    for (const input of told(meta.inputs)) {
        const name = input.short === '' ? written(input) : `${written(input)}\`, \`-${input.short}`;
        lines += `- \`${name}\`: ${input.help}\n`;
    }
    return lines;
}

function confirmLine(meta: Meta): string {
    if (meta.confirmationHelp !== undefined) {
        return `- \`--confirm\`: ${meta.confirmationHelp}\n`;
    }
    if (meta.yesFor !== undefined) {
        return `- \`--yes\`: required only for \`${meta.yesFor.join('` or `')}\`. Read the warning and ${ask}.\n`;
    }
    if (namesLeftOut(meta)) {
        return `- \`--confirm\`: type \`<${meta.names}>\` again to confirm what the call does, or the machine's name when no \`<${meta.names}>\` is named. Without it the call says what it would do and stops: ${ask}.\n`;
    }
    if (meta.names !== '') {
        const marked = confirmedByMark(meta)
            ? '- `--yes`: only after `--seen`, and only typed in a machine, which confirms by that mark and never by the name.\n'
            : '';
        return `- \`--confirm\`: type \`<${meta.names}>\` again to confirm what the call does. Without it the call says what it would do and stops: ${ask}.\n${marked}`;
    }
    if (meta.when !== '') {
        return `- \`--confirm\`: with \`--${meta.when} ${meta.word}\`, type \`${meta.word}\` again to confirm what it opens. Without it the call lists what it opens and stops: ${ask}.\n`;
    }
    if (meta.word !== '') {
        return `- \`--confirm\`: type \`${meta.word}\` again to confirm what the call does. Without it the call says what it would do and stops: ${ask}.\n`;
    }
    if (meta.erases !== '') {
        return `- \`--yes\`: confirm what the call changes. Without it the call lists the change and stops: ${ask}.\n- \`--confirm\`: with \`--${meta.erases}\`, type the machine's name again to confirm what it erases there; \`--yes\` does not. Ask the person first.\n`;
    }
    return meta.confirms
        ? `- \`--yes\`: confirm what the call does. Without it the call says what it would do and stops: ${ask}.\n`
        : '';
}

function errorLines(meta: Meta): string {
    if (meta.errors.length === 0) {
        return '';
    }
    let lines = '\nWhen it fails:\n\n';
    for (const mode of meta.errors) {
        lines += `- \`${mode.code}\` (${mode.type}, exit ${exit(mode.type)}): ${mode.declared.when}. Repair: ${mode.declared.repair}.\n`;
    }
    return lines;
}

type SkillCall = Meta & { readonly note?: string };

function section(program: string, meta: SkillCall): string {
    let text = `\n## ${brick(meta)} ${verb(meta)}\n\n${meta.summary}\n\n\`\`\`sh\n${program} ${meta.example}\n\`\`\`\n\n`;
    text += `Usage: \`${usage(program, meta)}\`\n`;
    if (meta.inputs.length > 0 || meta.confirms || meta.plans) {
        text += '\n';
    }
    text += inputLines(meta);
    if (meta.plans) {
        text +=
            '- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.\n';
    }
    text += confirmLine(meta);
    if (meta.watch) {
        text +=
            '\nIt keeps answering, the whole document again each time it changes, until it is interrupted.\n';
    }
    if (meta.follows) {
        text +=
            '\nWhen it follows, it keeps answering, each new part as it comes, until it is interrupted.\n';
    }
    return text + errorLines(meta);
}

// value: the SKILL.md an agent reads to use one brick, built from the same declarations its commands are derived from.
export function skill(
    program: string,
    name: string,
    purpose: string,
    calls: readonly SkillCall[],
): string {
    let text = `---\nname: ${name}\ndescription: ${purpose}\n---\n\n# ${name}\n\n${purpose}\n\n`;
    text +=
        'Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.\n';
    for (const meta of calls) {
        text += section(program, meta);
        const { note } = meta;
        if (note !== undefined) {
            text += `\n${note}\n`;
        }
    }
    return text;
}
