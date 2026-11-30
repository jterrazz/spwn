package host

import (
	"fmt"
	"strings"

	"spwn.sh/core/extension"
)

// value: whether an extension is written, or is the names of what it will give.
func Status(e extension.Extension) string {
	if e.Outline != nil {
		return "outline"
	}
	return "living"
}

// value: the `extension.yaml` of an extension: what a store lists without running it, written from the value and
// never by hand. An absent list is an absent contribution.
func Manifest(e extension.Extension) string {
	var b strings.Builder
	fmt.Fprintf(&b, "extension: %s\nsummary: '%s'\napi: %d\nstatus: %s\n", e.Name, strings.ReplaceAll(e.Summary, "'", "''"), extension.API, Status(e))
	if e.Space != "" {
		fmt.Fprintf(&b, "space: %s\n", e.Space)
	}
	if e.Opt {
		b.WriteString("opt: true\n")
	}
	list := func(name string, items []string) {
		if len(items) == 0 {
			return
		}
		b.WriteString(name + ":\n")
		for _, item := range items {
			b.WriteString("    - " + item + "\n")
		}
	}
	commands := func() {
		if len(e.Commands) > 0 {
			b.WriteString("commands:\n")
		}
		for _, command := range e.Commands {
			fmt.Fprintf(&b, "    - call: %s\n      on: %s\n", command.Call, command.On)
			for _, mark := range []struct {
				name string
				set  bool
			}{
				{"bare", command.Bare}, {"far", command.Far}, {"plans", command.Plans}, {"confirms", command.Confirms},
				{"names", command.Names}, {"fans", command.Fans}, {"watches", command.Watches}, {"terminal", command.Terminal}, {"owed", command.Owed},
			} {
				if mark.set {
					b.WriteString("      " + mark.name + ": true\n")
				}
			}
			if len(command.Inputs) > 0 {
				b.WriteString("      inputs:\n")
			}
			for _, in := range command.Inputs {
				fmt.Fprintf(&b, "          - name: %s\n            as: %s\n", in.Name, in.As)
				for _, held := range [][2]string{{"of", in.Of}, {"takes", string(in.Takes)}, {"grammar", string(in.Grammar)}} {
					if held[1] != "" {
						b.WriteString("            " + held[0] + ": " + held[1] + "\n")
					}
				}
				if len(in.Among) > 0 {
					b.WriteString("            among:\n")
				}
				for _, one := range in.Among {
					b.WriteString("                - '" + one + "'\n")
				}
				for _, mark := range []struct {
					name string
					set  bool
				}{{"required", in.Required}, {"many", in.Many}, {"owed", in.Owed}, {"subject", in.Subject}} {
					if mark.set {
						b.WriteString("            " + mark.name + ": true\n")
					}
				}
				if in.Default != "" {
					b.WriteString("            default: '" + strings.ReplaceAll(in.Default, "'", "''") + "'\n")
				}
				if len(in.Without) > 0 {
					b.WriteString("            without:\n")
				}
				for _, other := range in.Without {
					b.WriteString("                - " + other + "\n")
				}
				if in.Shape != "" {
					b.WriteString("            shape: " + in.Shape + "\n")
				}
			}
			switch {
			case command.Refuses == nil:
			case len(command.Refuses) == 0:
				b.WriteString("      refuses: []\n")
			default:
				b.WriteString("      refuses:\n")
			}
			for _, code := range command.Refuses {
				b.WriteString("          - " + code + "\n")
			}
			if command.Question != (extension.Question{}) {
				b.WriteString("      question:\n")
				for _, said := range [][2]string{{"title", command.Question.Title}, {"detail", command.Question.Detail}, {"loses", command.Question.Loses}} {
					b.WriteString("          " + said[0] + ": '" + strings.ReplaceAll(said[1], "'", "''") + "'\n")
				}
			}
		}
	}
	var grants, kinds, calls, keys, checks []string
	for _, grant := range e.Grants {
		grants = append(grants, string(grant))
	}
	if o := e.Outline; o != nil {
		list("grants", grants)
		list("kinds", o.Kinds)
		list("calls", o.Calls)
		commands()
		list("keys", o.Keys)
		if len(o.Pages) > 0 {
			b.WriteString("pages:\n")
		}
		for _, shown := range o.Pages {
			fmt.Fprintf(&b, "    - id: %s\n      title: '%s'\n      icon: %s\n      order: %d\n", shown.ID, strings.ReplaceAll(shown.Title, "'", "''"), shown.Icon, shown.Order)
		}
		list("checks", o.Checks)
		list("configuration", o.Configuration)
		if len(o.Awaits) > 0 {
			b.WriteString("awaits:\n")
		}
		for _, awaited := range o.Awaits {
			b.WriteString("    - '" + strings.ReplaceAll(awaited, "'", "''") + "'\n")
		}
		return b.String()
	}
	for _, kind := range e.Kinds {
		kinds = append(kinds, kind.Name)
	}
	for _, bound := range e.Calls {
		calls = append(calls, bound(nil).Meta().Name)
	}
	for _, key := range e.Keys {
		keys = append(keys, key.Name)
	}
	for _, check := range e.Checks {
		checks = append(checks, check.Name)
	}
	list("grants", grants)
	list("kinds", kinds)
	list("calls", calls)
	commands()
	list("keys", keys)
	if len(e.Pages) > 0 {
		b.WriteString("pages:\n")
	}
	for _, shown := range e.Pages {
		fmt.Fprintf(&b, "    - id: %s\n      title: '%s'\n      icon: %s\n      order: %d\n      pattern: %s\n      call: %s\n", shown.ID, strings.ReplaceAll(shown.Title, "'", "''"), shown.Icon, shown.Order, shown.Pattern, shown.Answers)
		if shown.Code != "" {
			b.WriteString("      code: " + shown.Code + "\n")
		} else {
			b.WriteString("      blocks: true\n")
		}
		if shown.Brief != nil {
			b.WriteString("      brief: true\n")
		}
	}
	list("checks", checks)
	var jobs, histories []string
	for _, job := range e.Jobs {
		jobs = append(jobs, job.Name)
	}
	for _, history := range e.Histories {
		histories = append(histories, history.Name)
	}
	list("jobs", jobs)
	list("histories", histories)
	var configured []string
	for _, key := range e.Configuration.Keys {
		configured = append(configured, key.Name)
	}
	list("configuration", configured)
	return b.String()
}
