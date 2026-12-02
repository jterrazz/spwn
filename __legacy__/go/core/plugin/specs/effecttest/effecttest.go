package effecttest

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"spwn.sh/core/kernel/secret"
	"spwn.sh/core/plugin"
	"spwn.sh/specs/systems"
)

// invariant: the one run of a manifest on the fake systems, which the gate hands each case that claims an effect:
// every setting the document says has an effect is set to each value it takes and taken back, by the effect of that
// name, and leaves each system as it was. A setting that takes any text lists no value: its effect is held sound here,
// and proved on the values its own proof names, by Proves. A document that sets nothing on a system is red: nil says
// an effect was seen.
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
			findings = append(findings, vouched(manifest, effects[at], setting.Values...)...)
			if err := Withholds(effects[at], setting.Values...); err != nil {
				findings = append(findings, err.Error())
			}
			proved++
			if len(setting.Values) == 0 {
				if err := effects[at].Sound(); err != nil {
					findings = append(findings, effects[at].Name+": "+err.Error())
				}
				continue
			}
			findings = append(findings, check(effects[at], setting.Values...)...)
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

// invariant: a step of an effect is an admin step only where the manifest of its plugin says `needs: sudo` for its
// app: one that claims root under a manifest that does not is said, for each value and for the taking back.
func vouched(manifest plugin.Manifest, given plugin.Effect, values ...string) []string {
	if manifest.App != nil && manifest.App.Root(plugin.Method{}) {
		return nil
	}
	var findings []string
	claims := func(how string, steps []plugin.Step) {
		for i, step := range steps {
			if step.Root() {
				findings = append(findings, fmt.Sprintf("%s: %s, step %d (%s) claims root, and the manifest does not say it needs the rights of an administrator", given.Name, how, i+1, step.Does()))
			}
		}
	}
	for _, value := range values {
		if given.Set == nil {
			break
		}
		if steps, err := given.Set(value); err == nil {
			claims(fmt.Sprintf("set %q", value), steps)
		}
	}
	claims("undo", given.Undo)
	return findings
}

// invariant: an effect is proved on every fake system that has the programs its steps run, from a fresh machine and
// from each ground a case of one of those programs lays: each value is set, then taken back, and every step exits
// 0. What each program reads of the machine after the taking back is what it read before the value was set, so an
// undo that takes away what the machine already held is refused; and so are its files, so an undo that leaves a file
// no program reads any more is refused too. Every file the value or its undo changes on the way is one the effect
// declares, so the files a setting changes are a part of those its steps say. A set stopped after any of its steps,
// as a run killed there leaves it, is finished by the next: set again, the machine is as one whole set leaves it, so
// the undo that follows takes it back whole. Every finding is said, system by system, value by value, ground by ground.
func check(given plugin.Effect, values ...string) []string {
	if err := given.Sound(); err != nil {
		return []string{given.Name + ": " + err.Error()}
	}
	if given.Blocks != nil {
		return placed(given, values...)
	}
	if len(values) == 0 {
		return []string{given.Name + ": proved with no value: name each value the effect takes"}
	}
	grounds, err := systems.Grounds()
	if err != nil {
		return []string{given.Name + ": " + err.Error()}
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
			if unsaid := unsound(steps); len(unsaid) > 0 {
				ran = true
				for _, finding := range unsaid {
					findings = append(findings, fmt.Sprintf("%s on %s: set %q, %s", given.Name, system.Name, value, finding))
				}
				continue
			}
			declared := writes(append(slices.Clone(steps), given.Undo...))
			runs := programs(append(slices.Clone(steps), given.Undo...))
			if !system.Has(runs) {
				continue
			}
			ran = true
			for _, ground := range append([]string{""}, slices.Sorted(maps.Keys(grounds))...) {
				if program, _, _ := strings.Cut(ground, "/"); ground != "" && !slices.Contains(runs, program) {
					continue
				}
				where, had := given.Name+" on "+system.Name, "a fresh machine had"
				if ground != "" {
					where, had = where+", on the ground "+ground, "it had"
				}
				machine := system.Boot(grounds[ground])
				before, held := machine.Observe(), maps.Clone(machine.State.Files)
				failed := run(machine, where, value, "set", steps)
				findings = append(findings, failed...)
				set, whole := maps.Clone(machine.State.Files), machine.Observe()
				if len(failed) == 0 {
					findings = append(findings, finished(system, grounds[ground], where, value, steps, whole, set)...)
				}
				findings = append(findings, run(machine, where, value, "undo", given.Undo)...)
				after := machine.Observe()
				switch left := changed(held, machine.State.Files); {
				case !maps.EqualFunc(before, after, slices.Equal):
					after, before := apart(after, before), apart(before, after)
					findings = append(findings, fmt.Sprintf("%s: set %q then undo leaves %s, where %s %s", where, value, said(after), had, said(before)))
				case len(left) > 0:
					findings = append(findings, fmt.Sprintf("%s: set %q then undo leaves %s", where, value, strings.Join(left, "; ")))
				}
				for _, file := range undeclared(declared, machine.State.Home, held, set, machine.State.Files) {
					findings = append(findings, fmt.Sprintf("%s: set %q or its undo changes the file %s, which the effect does not declare", where, value, file))
				}
			}
		}
	}
	if !ran {
		findings = append(findings, given.Name+": no fake system has the programs its steps run")
	}
	return findings
}

// value: one secret of each family the screen of `core/kernel/secret` withholds, as S4-13's property at the failure
// boundary draws them, each issuer prefix built by join so no file holds a string a push protection reads as a token.
var secrets = []string{
	"g" + "hp_" + strings.Repeat("A1b2C3d4", 5)[:36],
	"github" + "_pat_" + strings.Repeat("Q7r8S9t0", 5),
	"sk-" + "ant-api03-" + strings.Repeat("Zx9Yw8", 7)[:40],
	"AK" + "IA" + "ABCDEFGH23456789",
	"-----BEGIN OPENSSH " + "PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH " + "PRIVATE KEY-----",
	"https://bot:Hunter2Q9xPa55@git.example/o/r",
	"Authorization: Bearer Hunter2Q9xPa55",
}

// invariant: S4-13's property, held at the outputs of an effect: whatever secret it is handed as a value, it is
// refused in a sentence that holds no byte of it; and no step of a value it takes, nor of its undo, nor a line of a
// block, names a private key, reads one or copies one, or holds a shape the screen withholds.
func Withholds(given plugin.Effect, values ...string) error {
	var findings []string
	for _, held := range secrets {
		var err error
		if given.Blocks != nil {
			_, err = given.Blocks(held)
		} else if given.Set != nil {
			_, err = given.Set(held)
		}
		switch {
		case err == nil:
			findings = append(findings, given.Name+": a secret is taken as a value")
		case strings.Contains(err.Error(), held) || secret.Issued(err.Error()):
			findings = append(findings, given.Name+": its refusal of a secret repeats it")
		}
	}
	words := []string{}
	steps := slices.Clone(given.Undo)
	for _, value := range values {
		if given.Set != nil {
			set, err := given.Set(value)
			if err != nil {
				return fmt.Errorf("%s: %q is refused: %w", given.Name, value, err)
			}
			steps = append(steps, set...)
		}
		if given.Blocks != nil {
			blocks, err := given.Blocks(value)
			if err != nil {
				return fmt.Errorf("%s: %q is refused: %w", given.Name, value, err)
			}
			for _, block := range blocks {
				words = append(words, block.File, strings.Join(block.Lines, "\n"))
			}
		}
	}
	for _, step := range steps {
		words = append(words, step.Does(), strings.Join(step.Run(), " "), strings.Join(step.Files(), " "))
	}
	said := strings.Join(words, "\n")
	if _, withheld := secret.Screen(said); withheld || secret.Issued(said) {
		findings = append(findings, given.Name+": its steps hold a shape the screen withholds")
	}
	for _, private := range []string{".ssh/id_", "PRIVATE KEY", "cp ", "cat "} {
		if strings.Contains(said, private) {
			findings = append(findings, given.Name+": its steps name or move a private key: "+private)
		}
	}
	if len(findings) > 0 {
		return errors.New(strings.Join(findings, "; "))
	}
	return nil
}

// invariant: the proof of an effect whose setting takes any text, on the values its own proof names: the same proof
// Run gives a setting that lists its values, every finding said.
func Proves(given plugin.Effect, values ...string) error {
	if findings := check(given, values...); len(findings) > 0 {
		return errors.New(strings.Join(findings, "; "))
	}
	return nil
}

// invariant: an effect of blocks runs nothing on a system: the core writes its blocks through the door of the files,
// and the proof of that writing is the setting brick's. What is proved here is each value the document lists: taken,
// and every block it keeps sound. A document that lists no value leaves the values to the effect's own proof.
func placed(given plugin.Effect, values ...string) []string {
	var findings []string
	for _, value := range values {
		blocks, err := given.Blocks(value)
		if err != nil {
			findings = append(findings, fmt.Sprintf("%s: %q is refused: %v", given.Name, value, err))
			continue
		}
		for _, block := range blocks {
			if err := block.Sound(); err != nil {
				findings = append(findings, fmt.Sprintf("%s: %q: %v", given.Name, value, err))
			}
		}
	}
	return findings
}

// invariant: a set stopped after each of its steps but the last, then set again from there, leaves the machine as
// one whole set does: what each program reads, and every file. A run of the next set that fails is said too.
func finished(system systems.System, ground map[string]string, where, value string, steps []plugin.Step, whole map[string][]string, files map[string]string) []string {
	var findings []string
	for stopped := 1; stopped < len(steps); stopped++ {
		machine := system.Boot(ground)
		if failed := run(machine, where, value, "set", steps[:stopped]); len(failed) > 0 {
			return append(findings, failed...)
		}
		next := fmt.Sprintf("set again after a set stopped after step %d", stopped)
		if failed := run(machine, where, value, next, steps); len(failed) > 0 {
			findings = append(findings, failed...)
			continue
		}
		switch again := machine.Observe(); {
		case !maps.EqualFunc(whole, again, slices.Equal):
			findings = append(findings, fmt.Sprintf("%s: set %q stopped after step %d then set again leaves %s, where a whole set leaves %s", where, value, stopped, said(apart(again, whole)), said(apart(whole, again))))
		case !maps.Equal(files, machine.State.Files):
			findings = append(findings, fmt.Sprintf("%s: set %q stopped after step %d then set again leaves %s, where a whole set does not", where, value, stopped, strings.Join(changed(files, machine.State.Files), "; ")))
		}
	}
	return findings
}

// value: what a step of an effect fails to say, each with its place: a step that is not sound, or cannot say its writes.
func unsound(steps []plugin.Step) []string {
	var findings []string
	for i, given := range steps {
		if err := plugin.Said(given); err != nil {
			findings = append(findings, fmt.Sprintf("step %d (%s): %v", i+1, given.Does(), err))
		}
	}
	return findings
}

// value: every file the steps say they may change, each once.
func writes(steps []plugin.Step) []string {
	var files []string
	for _, given := range steps {
		files = append(files, given.Files()...)
	}
	slices.Sort(files)
	return slices.Compact(files)
}

// value: what each program reads of a machine of each system that has the programs of the steps, booted on a ground
// a case lays, as `git/included`, and brought to a value by the effect, by the name of the system; a value refused, a
// ground no case lays and a step that does not exit 0 are an error.
func Reads(given plugin.Effect, value, ground string) (map[string]map[string][]string, error) {
	grounds, err := systems.Grounds()
	if err != nil {
		return nil, err
	}
	laid, found := grounds[ground]
	if !found {
		return nil, errors.New("no case lays the ground " + ground)
	}
	steps, err := given.Set(value)
	if err != nil {
		return nil, err
	}
	read := map[string]map[string][]string{}
	for _, system := range systems.All() {
		if !system.Has(programs(steps)) {
			continue
		}
		machine := system.Boot(laid)
		if failed := run(machine, given.Name+" on "+system.Name, value, "set", steps); len(failed) > 0 {
			return nil, errors.New(strings.Join(failed, "; "))
		}
		read[system.Name] = machine.Observe()
	}
	return read, nil
}

func run(machine *systems.Machine, where, value, phase string, steps []plugin.Step) []string {
	var findings []string
	for i, step := range steps {
		answer, err := machine.Run(step.Run(), "")
		switch {
		case err != nil:
			findings = append(findings, fmt.Sprintf("%s: %s %q, step %d (%s): %v", where, phase, value, i+1, step.Does(), err))
		case answer.Exit != 0:
			findings = append(findings, fmt.Sprintf("%s: %s %q, step %d (%s): `%s` exits %d", where, phase, value, i+1, step.Does(), strings.Join(step.Run(), " "), answer.Exit))
		}
	}
	return findings
}

// invariant: each file the machine holds after the taking back that it did not hold before, holds no more, or holds
// otherwise, by its path. An empty file where there was none is no change: git leaves its global file so once its last
// key is unset, and an empty file is read as none. A folder made is no change either: no program reads an empty folder,
// and an undo that took it away could take the user's.
func changed(before, after map[string]string) []string {
	var said []string
	for _, file := range slices.Sorted(maps.Keys(after)) {
		was, held := before[file]
		switch {
		case !held && after[file] != "":
			said = append(said, "the file "+file+", which was not there")
		case held && was != after[file]:
			said = append(said, "the file "+file+" changed")
		}
	}
	for _, file := range slices.Sorted(maps.Keys(before)) {
		if _, kept := after[file]; !kept {
			said = append(said, "no file "+file+", which was there")
		}
	}
	return said
}

// invariant: the files that change from each state of the machine to the next and that the effect does not declare,
// each once, by the path it declares a file by: from the home, or from the root outside it. A file that appears
// empty where there was none is no change, as for the taking back.
func undeclared(declared []string, home string, states ...map[string]string) []string {
	var said []string
	for i := 1; i < len(states); i++ {
		was, is := states[i-1], states[i]
		files := append(slices.Collect(maps.Keys(was)), slices.Collect(maps.Keys(is))...)
		slices.Sort(files)
		for _, file := range slices.Compact(files) {
			before, held := was[file]
			after, kept := is[file]
			if held == kept && before == after || !held && after == "" {
				continue
			}
			named := strings.TrimPrefix(file, home+"/")
			if !slices.Contains(declared, named) && !slices.Contains(said, named) {
				said = append(said, named)
			}
		}
	}
	return said
}

func programs(steps []plugin.Step) []string {
	var named []string
	for _, step := range steps {
		if run := step.Run(); len(run) > 0 && !slices.Contains(named, run[0]) {
			named = append(named, run[0])
		}
	}
	return named
}

// value: what each program read that the other reading did not, so a finding names the programs an undo changed and
// none of those it left as they were.
func apart(seen, other map[string][]string) map[string][]string {
	return maps.Collect(func(yield func(string, []string) bool) {
		for program, keys := range seen {
			if !slices.Equal(keys, other[program]) && !yield(program, keys) {
				return
			}
		}
	})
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
