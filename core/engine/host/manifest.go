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
				{"names", command.Names}, {"terminal", command.Terminal}, {"owed", command.Owed},
			} {
				if mark.set {
					b.WriteString("      " + mark.name + ": true\n")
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
		if len(o.Tabs) > 0 {
			b.WriteString("tabs:\n")
		}
		for _, tab := range o.Tabs {
			b.WriteString("    - id: " + tab + "\n")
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
	if len(e.Tabs) > 0 {
		b.WriteString("tabs:\n")
	}
	for _, tab := range e.Tabs {
		fmt.Fprintf(&b, "    - id: %s\n      title: '%s'\n      display: %s\n      call: %s\n", tab.ID, strings.ReplaceAll(tab.Title, "'", "''"), tab.Display, tab.Answers)
	}
	list("checks", checks)
	var glances, jobs, histories []string
	for _, glance := range e.Glances {
		glances = append(glances, glance.Name)
	}
	for _, job := range e.Jobs {
		jobs = append(jobs, job.Name)
	}
	for _, history := range e.Histories {
		histories = append(histories, history.Name)
	}
	list("glances", glances)
	list("jobs", jobs)
	list("histories", histories)
	var configured []string
	for _, key := range e.Configuration.Keys {
		configured = append(configured, key.Name)
	}
	list("configuration", configured)
	return b.String()
}
