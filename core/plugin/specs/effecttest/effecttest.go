package effecttest

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
)

// invariant: an effect is proved on every fake system that has the programs its steps run: from a fresh machine, each
// value is set, then taken back, and every step exits 0. What each program reads of the machine after the taking back
// is what it read before the value was set.
func Proves(t testing.TB, given plugin.Effect, values ...string) {
	t.Helper()
	for _, finding := range Check(given, values...) {
		t.Errorf("%s", finding)
	}
}

// invariant: a manifest proves its effects on the fake systems when every setting it says has an effect is set to
// each value it takes and taken back, by the effect of that name, and leaves each system as it was. A document no
// setting of which has an effect proves nothing, so taking `effect` out of it turns the run red. This is the one run
// a proof of the document on a system is: the gate hands it the document, and reads nil as the effect seen.
func Run(effects []plugin.Effect) func(document []byte) error {
	return func(document []byte) error {
		manifest, _, refused := plugin.Document.Parse("manifest", document)
		if len(refused) > 0 {
			return refused
		}
		var findings []string
		proved := 0
		for _, setting := range manifest.Settings {
			if !setting.Effect {
				continue
			}
			at := slices.IndexFunc(effects, func(e plugin.Effect) bool { return e.Name == setting.Name })
			if at < 0 {
				findings = append(findings, "the setting "+setting.Name+" has an effect, and no effect has its name")
				continue
			}
			findings = append(findings, Check(effects[at], setting.Values...)...)
			proved++
		}
		if proved == 0 && len(findings) == 0 {
			return errors.New("no setting of the document has an effect: nothing is set on a system")
		}
		if len(findings) > 0 {
			return errors.New(strings.Join(findings, "; "))
		}
		return nil
	}
}

// value: what is wrong with an effect, on each system, value by value; nothing when it is proved.
func Check(given plugin.Effect, values ...string) []string {
	if err := given.Sound(); err != nil {
		return []string{given.Name + ": " + err.Error()}
	}
	if len(values) == 0 {
		return []string{given.Name + ": proved with no value: name each value the effect takes"}
	}
	var findings []string
	ran := false
	for _, system := range systems.All() {
		for _, value := range values {
			steps, err := given.Set(value)
			if err != nil {
				findings = append(findings, fmt.Sprintf("%s on %s: %q is refused: %v", given.Name, system.Name, value, err))
				continue
			}
			if !system.Has(programs(append(slices.Clone(steps), given.Undo...))) {
				continue
			}
			ran = true
			machine := system.Boot(nil)
			before := machine.Observe()
			findings = append(findings, run(machine, given.Name, value, "set", steps)...)
			findings = append(findings, run(machine, given.Name, value, "undo", given.Undo)...)
			if after := machine.Observe(); !maps.EqualFunc(before, after, slices.Equal) {
				findings = append(findings, fmt.Sprintf("%s on %s: set %q then undo leaves %s, where a fresh machine had %s", given.Name, system.Name, value, said(after), said(before)))
			}
		}
	}
	if !ran {
		findings = append(findings, given.Name+": no fake system has the programs its steps run")
	}
	return findings
}

func run(machine *systems.Machine, name, value, phase string, steps []plugin.Step) []string {
	var findings []string
	for i, step := range steps {
		answer, err := machine.Run(step.Run, "")
		switch {
		case err != nil:
			findings = append(findings, fmt.Sprintf("%s on %s: %s %q, step %d (%s): %v", name, machine.System.Name, phase, value, i+1, step.Does, err))
		case answer.Exit != 0:
			findings = append(findings, fmt.Sprintf("%s on %s: %s %q, step %d (%s): `%s` exits %d", name, machine.System.Name, phase, value, i+1, step.Does, strings.Join(step.Run, " "), answer.Exit))
		}
	}
	return findings
}

func programs(steps []plugin.Step) []string {
	var named []string
	for _, step := range steps {
		if len(step.Run) > 0 && !slices.Contains(named, step.Run[0]) {
			named = append(named, step.Run[0])
		}
	}
	return named
}

func said(seen map[string][]string) string {
	var parts []string
	for _, program := range slices.Sorted(maps.Keys(seen)) {
		keys := "nothing"
		if len(seen[program]) > 0 {
			keys = strings.Join(seen[program], ", ")
		}
		parts = append(parts, program+": "+keys)
	}
	return strings.Join(parts, "; ")
}
