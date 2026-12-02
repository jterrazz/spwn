package systems

import (
	"bytes"
	"fmt"
	"go/parser"
	"go/token"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"go.yaml.in/yaml/v3"
)

// value: where the cases of a program are, from the folder of the fake systems: the folder a case is in names the one
// program its runs call, which is what the case needs of a system.
const Cases = "programs/*/cases/*.spec.yaml"

// value: what every case's environment opens with: its working directory is the home of the user, so `--global`
// reads and writes the ground the case laid, on the fake and in a guest alike.
const home = "HOME=$WORKDIR"

// value: one behaviour of one program, as a spec document of the shared test framework: the ground it lays as the
// home, and its runs, each the words after the program, with its exit and its streams byte for byte. The real run
// writes what a run says; a model is held to it. The reader takes a subset of the grammar, and reads one thing more
// from the name: the kernel a case needs, for a behaviour only a system of that kernel has, as `data-on-darwin.spec.yaml`
// says, none for every system.
type Case struct {
	Description string                         `yaml:"description"`
	Kernel      string                         `yaml:"-"`
	Fixture     string                         `yaml:"fixture"`
	Env         []string                       `yaml:"env"`
	Serve       []map[string]map[string]string `yaml:"serve"`
	Runs        []struct {
		Command string `yaml:"command"`
		Stdin   string `yaml:"stdin"`
		Exit    int    `yaml:"exit"`
		Stdout  string `yaml:"stdout"`
		Stderr  string `yaml:"stderr"`
	} `yaml:"runs"`
}

// value: every case of every program, by its path from the folder of the fake systems.
func Read(fsys fs.FS) (map[string]Case, error) {
	paths, err := fs.Glob(fsys, Cases)
	if err != nil {
		return nil, err
	}
	cases := map[string]Case{}
	for _, name := range paths {
		raw, err := fs.ReadFile(fsys, name)
		if err != nil {
			return nil, err
		}
		decoder := yaml.NewDecoder(bytes.NewReader(raw))
		decoder.KnownFields(true)
		var c Case
		if err := decoder.Decode(&c); err != nil {
			return nil, fmt.Errorf("%s: %w", name, err)
		}
		for _, system := range All() {
			if strings.HasSuffix(path.Base(name), "-on-"+strings.ToLower(system.Ground.Hardware.Kernel)+".spec.yaml") {
				c.Kernel = system.Ground.Hardware.Kernel
			}
		}
		cases[name] = c
	}
	return cases, nil
}

// value: the environment a case of the program runs in: the home, then what its model sets beside it.
func envOf(program string) []string {
	env := []string{home}
	for _, model := range models {
		if model.Program == program {
			env = append(env, model.Env...)
		}
	}
	return env
}

// value: the program a case calls, named by the folder it is in.
func programOf(name string) string {
	return path.Base(path.Dir(path.Dir(name)))
}

// invariant: a case runs on every system that has its program, from a fresh machine with its fixture laid as the
// home; each run is the program and the words of its command split on spaces, and what it answers is the case's,
// exact. A case no system can run is refused, and so is one that does not run in its home.
func Verify(fsys fs.FS) (findings []string, ran []string) {
	cases, err := Read(fsys)
	if err != nil {
		return []string{err.Error()}, nil
	}
	for _, name := range slices.Sorted(maps.Keys(cases)) {
		c := cases[name]
		program := programOf(name)
		runnable := slices.DeleteFunc(All(), func(s System) bool { return !s.Runs(program, c) })
		if len(runnable) == 0 {
			findings = append(findings, fmt.Sprintf("%s: runs %s, which no system has: a case runs on a system that has its program and its kernel", name, program))
			continue
		}
		if env := envOf(program); !slices.Equal(c.Env, env) {
			findings = append(findings, fmt.Sprintf("%s: env %v: a case runs with its working directory as the home, `env: [%s]`, and nothing else", name, c.Env, strings.Join(env, ", ")))
			continue
		}
		ground, err := fixture(fsys, path.Dir(name), c.Fixture)
		if err != nil {
			findings = append(findings, name+": "+err.Error())
			continue
		}
		for _, system := range runnable {
			machine := system.Boot(ground)
			if err := serve(machine, program, c.Serve); err != nil {
				findings = append(findings, fmt.Sprintf("%s on %s: %v", name, system.Name, err))
				continue
			}
			for i, r := range c.Runs {
				where := fmt.Sprintf("%s on %s, run %d `%s`", name, system.Name, i+1, r.Command)
				answer, err := machine.Run(append([]string{program}, strings.Fields(r.Command)...), r.Stdin)
				if err != nil {
					findings = append(findings, where+": "+err.Error())
					break
				}
				if answer.Exit != r.Exit {
					findings = append(findings, fmt.Sprintf("%s: exits %d, the case says %d", where, answer.Exit, r.Exit))
				}
				if !Same(homed(r.Stdout, system), answer.Stdout) {
					findings = append(findings, fmt.Sprintf("%s: prints %q on stdout, the case says %q", where, answer.Stdout, r.Stdout))
				}
				if !Same(homed(r.Stderr, system), answer.Stderr) {
					findings = append(findings, fmt.Sprintf("%s: prints %q on stderr, the case says %q", where, answer.Stderr, r.Stderr))
				}
			}
			ran = append(ran, machine.Ran...)
		}
	}
	slices.Sort(findings)
	return findings, ordered(ran)
}

// value: the processes a case starts before its first run, in the mapping form of the framework's `serve:`, each one
// word and the variables it is given.
func serve(machine *Machine, program string, entries []map[string]map[string]string) error {
	for _, entry := range entries {
		if len(entry) != 1 {
			return fmt.Errorf("serve %v: an entry is one word and its variables, `- <word>: { KEY: value }`", entry)
		}
		for word, env := range entry {
			if err := machine.Serve(program, word, env); err != nil {
				return err
			}
		}
	}
	return nil
}

// value: the word a stream of a case says the home by, as its environment does: the folder the run made its home,
// which the guest writes back as this word and a fake system reads as the home of its user.
const Workdir = "$WORKDIR"

func homed(said string, system System) string {
	return strings.ReplaceAll(said, Workdir, system.Ground.Home)
}

// value: the one token of the shared framework a case of a fake system may hold: a moment, as the program prints the
// time it read from the disk.
const moment = "{{iso8601}}"

var momentWritten = regexp.MustCompile(`^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z`)

// invariant: a stream is what the case says, byte for byte, but where the case says `{{iso8601}}`, which stands for
// one moment written in UTC to the second.
func Same(said, printed string) bool {
	parts := strings.Split(said, moment)
	if !strings.HasPrefix(printed, parts[0]) {
		return false
	}
	printed = printed[len(parts[0]):]
	for _, part := range parts[1:] {
		at := momentWritten.FindStringIndex(printed)
		if at == nil || !strings.HasPrefix(printed[at[1]:], part) {
			return false
		}
		printed = printed[at[1]+len(part):]
	}
	return printed == ""
}

// value: the files of a fixture, a folder named with its trailing `/` under the `__fixtures__/` beside the case, by
// their path inside it; none for a case that lays nothing.
func fixture(fsys fs.FS, dir, named string) (map[string]string, error) {
	files := map[string]string{}
	if named == "" {
		return files, nil
	}
	if !strings.HasPrefix(named, "./__fixtures__/") || !strings.HasSuffix(named, "/") {
		return nil, fmt.Errorf("fixture %q: a ground is a folder under the `__fixtures__/` beside the case, written `./__fixtures__/<name>/`", named)
	}
	root := path.Join(dir, named)
	err := fs.WalkDir(fsys, root, func(name string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		raw, err := fs.ReadFile(fsys, name)
		files[strings.TrimPrefix(name, root+"/")] = string(raw)
		return err
	})
	return files, err
}

// value: the claims of the models that no case ran, each in the words a person reads.
func Unexercised(ran []string) []string {
	var findings []string
	for _, model := range models {
		for _, claim := range model.Claims {
			if name := claim.Name(model.Program); !slices.Contains(ran, name) {
				findings = append(findings, "a claim nobody proved: `"+name+"`: add a case that runs it")
			}
		}
	}
	slices.Sort(findings)
	return findings
}

// value: where the models are, from the folder of the fake systems, and the import path each is known by.
const (
	modelFiles = "programs/*/*.go"
	modelPath  = "spwn.sh/specs/systems/programs/"
)

// invariant: a model imports no other model: two programs meet in the state alone.
func Apart(fsys fs.FS) []string {
	var findings []string
	files, _ := fs.Glob(fsys, modelFiles)
	for _, name := range files {
		raw, err := fs.ReadFile(fsys, name)
		if err != nil {
			findings = append(findings, name+": "+err.Error())
			continue
		}
		parsed, err := parser.ParseFile(token.NewFileSet(), name, raw, parser.ImportsOnly)
		if err != nil {
			findings = append(findings, name+": "+err.Error())
			continue
		}
		own := modelPath + path.Base(path.Dir(name))
		for _, spec := range parsed.Imports {
			imported, _ := strconv.Unquote(spec.Path.Value)
			if strings.HasPrefix(imported+"/", modelPath) && imported != own && !strings.HasPrefix(imported, own+"/") {
				findings = append(findings, fmt.Sprintf("%s: imports %s: a model imports no other model; two programs meet in the state", name, strings.TrimPrefix(imported, "spwn.sh/")))
			}
		}
	}
	return findings
}

func ordered(set []string) []string {
	set = slices.Clone(set)
	slices.Sort(set)
	return slices.Compact(set)
}
