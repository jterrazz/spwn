package domain

import (
	"slices"
	"strings"

	"spwn.sh/core/kernel/step"
	"spwn.sh/core/plugin"
)

// value: the manager a way is known by to the owner, as `--manager` and `--to` name it.
func Manager(way string) string {
	if way == "cask" {
		return "brew"
	}
	return way
}

// value: the names a method asks of its manager, which an install record keeps; none for a way that keeps no
// record, whose install the owner alone may take back.
func Names(method plugin.Method) []string {
	switch Way(method) {
	case "apt":
		return slices.Clone(method.Apt)
	case "cask":
		return []string{method.Cask}
	}
	return nil
}

// value: the files a manager writes as it installs, which its steps say: its own folders, never the owner's home.
var writes = map[string][]string{
	"apt":  {"/usr", "/etc", "/var/lib/dpkg"},
	"cask": {"/Applications", "/opt/homebrew"},
	"bun":  {".bun"},
}

// value: the most bytes a fetched script's body may hold: Linux takes no word of a command longer than 128 KiB.
const MostBody = 128 << 10

// value: what a script install asked, which its record keeps as its one name: the address it fetches, or the words it
// runs when it says them itself.
func Asked(script plugin.Script) string {
	if script.Run != "" {
		return script.Run
	}
	return script.URL
}

// invariant: the steps of an install, one per name its manager is asked, each saying what it may change; a script
// cannot say its writes, so its step says why, and the plan that holds it asks the owner. A script fetched from its
// address runs the very bytes that were fetched and hashed, handed to `sh -c` whole, never fetched or read again. A
// method the manifest marks `needs: sudo` gives admin steps, which run through the one port of root alone.
func Installs(name string, app plugin.App, method plugin.Method, body string) []step.Step {
	var steps []step.Step
	switch Way(method) {
	case "apt":
		for _, pkg := range method.Apt {
			steps = append(steps, step.Writes("install "+pkg+" with apt for "+name, []string{"apt-get", "install", "-y", "-qq", pkg}, writes["apt"]...))
		}
	case "cask":
		steps = append(steps, step.Writes("install the cask "+method.Cask+" for "+name, []string{"brew", "install", "--cask", method.Cask}, writes["cask"]...))
	case "bun":
		steps = append(steps, step.Writes("install "+method.Bun+" with bun for "+name, []string{"bun", "add", "-g", method.Bun}, writes["bun"]...))
	case "script":
		run := []string{"sh", "-c", method.Script.Run}
		if method.Script.Run == "" {
			run = []string{"sh", "-c", body}
		}
		steps = append(steps, step.WritesUnknown("run the install script of "+name, run, "it runs a script, whose writes are not declared"))
	}
	if app.Root(method) {
		for i := range steps {
			steps[i] = steps[i].AsRoot()
		}
	}
	return steps
}

// invariant: the steps of an update, one per name the record holds, through the manager it was installed by.
func Updates(name string, app plugin.App, method plugin.Method, names []string) []step.Step {
	var steps []step.Step
	for _, pkg := range names {
		switch Way(method) {
		case "apt":
			steps = append(steps, step.Writes("update "+pkg+" with apt for "+name, []string{"apt-get", "install", "-y", "-qq", "--only-upgrade", pkg}, writes["apt"]...))
		case "cask":
			steps = append(steps, step.Writes("update the cask "+pkg+" for "+name, []string{"brew", "upgrade", "--cask", pkg}, writes["cask"]...))
		}
	}
	if app.Root(method) {
		for i := range steps {
			steps[i] = steps[i].AsRoot()
		}
	}
	return steps
}

// value: the simulation a removal reads before anything runs: what the manager says it would remove, as the user,
// changing nothing; none for a way that simulates nothing.
func Simulation(way string, names []string) []string {
	if way != "apt" || len(names) == 0 {
		return nil
	}
	return append([]string{"apt-get", "-s", "remove"}, names...)
}

// invariant: a removal never widens: every program the simulation would remove that is not one of the names is
// named, and one named refuses the removal before anything runs.
func Widened(simulated string, names []string) []string {
	var wider []string
	for _, line := range strings.Split(simulated, "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 && fields[0] == "Remv" && !slices.Contains(names, fields[1]) && !slices.Contains(wider, fields[1]) {
			wider = append(wider, fields[1])
		}
	}
	return wider
}

// invariant: a removal runs as root only where the manifest says `needs: sudo`: on the app, or on the method of the
// record's way that asks its manager for the names the record holds. The way alone never makes it an admin step.
func RemovesAsRoot(app plugin.App, way string, names []string) bool {
	for _, method := range app.Methods {
		if Way(method) == way && slices.Equal(Names(method), names) && app.Root(method) {
			return true
		}
	}
	return app.Root(plugin.Method{})
}

// invariant: the step of a removal takes the names given and nothing else: no automatic removal of what they pulled
// in ever runs, so what they alone brought stays.
func Removes(name, way string, names []string, root bool) []step.Step {
	if len(names) == 0 {
		return nil
	}
	var steps []step.Step
	switch way {
	case "apt":
		steps = append(steps, step.Writes("remove "+strings.Join(names, ", ")+" with apt for "+name, append([]string{"apt-get", "remove", "-y", "-qq"}, names...), writes["apt"]...))
	case "cask":
		for _, cask := range names {
			steps = append(steps, step.Writes("remove the cask "+cask+" for "+name, []string{"brew", "uninstall", "--cask", cask}, writes["cask"]...))
		}
	}
	if root {
		for i := range steps {
			steps[i] = steps[i].AsRoot()
		}
	}
	return steps
}

// invariant: after its manager ran, interrupted or not, a record keeps of what it added only what the machine holds
// now: a name it does not hold is let go.
func Kept(record Record, held func(name string) bool) Record {
	kept := Record{Plugin: record.Plugin, Names: slices.Clone(record.Names), Added: []string{}}
	for _, name := range record.Added {
		if held(name) {
			kept.Added = append(kept.Added, name)
		}
	}
	return kept
}
