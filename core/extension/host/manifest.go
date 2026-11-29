package host

import (
	"fmt"
	"strings"

	"spwn.sh/core/extension"
)

// value: the `extension.yaml` of an extension: what a store lists without running it, written from the value and
// never by hand. An absent list is an absent contribution.
func Manifest(e extension.Extension) string {
	var b strings.Builder
	fmt.Fprintf(&b, "extension: %s\nsummary: '%s'\napi: %d\n", e.Name, strings.ReplaceAll(e.Summary, "'", "''"), extension.API)
	list := func(name string, items []string) {
		if len(items) == 0 {
			return
		}
		b.WriteString(name + ":\n")
		for _, item := range items {
			b.WriteString("    - " + item + "\n")
		}
	}
	var grants, kinds, calls, keys, settings, checks []string
	for _, grant := range e.Grants {
		grants = append(grants, string(grant))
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
	for _, setting := range e.Settings {
		settings = append(settings, setting.Name)
	}
	for _, check := range e.Checks {
		checks = append(checks, check.Name)
	}
	list("grants", grants)
	list("kinds", kinds)
	list("calls", calls)
	list("keys", keys)
	list("settings", settings)
	if len(e.Tabs) > 0 {
		b.WriteString("tabs:\n")
	}
	for _, tab := range e.Tabs {
		fmt.Fprintf(&b, "    - id: %s\n      title: '%s'\n      display: %s\n      call: %s\n", tab.ID, strings.ReplaceAll(tab.Title, "'", "''"), tab.Display, tab.Answers)
	}
	list("checks", checks)
	var configured []string
	for _, key := range e.Configuration.Keys {
		configured = append(configured, key.Name)
	}
	list("configuration", configured)
	return b.String()
}
