package generator

import (
	"fmt"
	"strings"

	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/command"
)

// value: the SKILL.md an agent reads to use one brick, built from the same
// declarations its commands are derived from.
func Skill(program, brick, purpose string, calls []call.Meta) string {
	var b strings.Builder
	fmt.Fprintf(&b, "---\nname: %s\ndescription: %s\n---\n\n# %s\n\n%s\n\n", brick, purpose, brick, purpose)
	b.WriteString("Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.\n")
	for _, meta := range calls {
		fmt.Fprintf(&b, "\n## %s %s\n\n%s\n\n```sh\n%s %s\n```\n\n", meta.Brick(), meta.Verb(), meta.Summary, program, meta.Example)
		fmt.Fprintf(&b, "Usage: `%s`\n", command.Usage(program, meta))
		if len(meta.Inputs) > 0 || meta.Confirms || meta.Plans {
			b.WriteString("\n")
		}
		for _, in := range meta.Inputs {
			name := command.Written(in)
			if in.Short != "" {
				name += "`, `-" + in.Short
			}
			fmt.Fprintf(&b, "- `%s`: %s\n", name, in.Help)
		}
		if meta.Plans {
			b.WriteString("- `--plan`: say the steps it would take and the files it would write, and change nothing.\n")
		}
		switch {
		case meta.Names != "":
			fmt.Fprintf(&b, "- `--confirm`: type `<%s>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.\n", meta.Names)
		case meta.When != "":
			fmt.Fprintf(&b, "- `--confirm`: with `--%s %s`, type `%s` again to confirm what it opens. Without it the call lists what it opens and stops: ask the person first.\n", meta.When, meta.Word, meta.Word)
		case meta.Word != "":
			fmt.Fprintf(&b, "- `--confirm`: type `%s` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.\n", meta.Word)
		case meta.Erases != "":
			fmt.Fprintf(&b, "- `--yes`: confirm what the call changes. Without it the call lists the change and stops: ask the person first.\n- `--confirm`: with `--%s`, type the machine's name again to confirm what it erases there; `--yes` does not. Ask the person first.\n", meta.Erases)
		case meta.Confirms:
			b.WriteString("- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.\n")
		}
		if meta.Watch {
			b.WriteString("\nIt keeps answering, the whole document again each time it changes, until it is interrupted.\n")
		}
		if meta.Follows {
			b.WriteString("\nWhen it follows, it keeps answering, each new part as it comes, until it is interrupted.\n")
		}
		if len(meta.Errors) > 0 {
			b.WriteString("\nWhen it fails:\n\n")
		}
		for _, mode := range meta.Errors {
			fmt.Fprintf(&b, "- `%s` (%s, exit %d): %s. Repair: %s.\n", mode.Code, mode.Type, mode.Type.Exit(), mode.When, mode.Repair)
		}
	}
	return b.String()
}
