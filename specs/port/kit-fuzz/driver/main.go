package main

import (
	"bufio"
	"encoding/json"
	"flag"
	"fmt"
	"maps"
	"math/rand/v2"
	"os"
	"slices"
	"strings"

	"spwn.sh/specs/systems"
	"spwn.sh/specs/systems/program"
)

// value: one thing a sequence does to a fake machine of the Go kit, and what the kit said: a run, its words and its
// input, or a process a case starts, its program, its word and its variables; then the answer or the error.
type step struct {
	Argv   []string          `json:"argv,omitempty"`
	Stdin  string            `json:"stdin,omitempty"`
	Serve  []string          `json:"serve,omitempty"`
	Env    map[string]string `json:"env,omitempty"`
	Exit   int               `json:"exit"`
	Stdout string            `json:"stdout"`
	Stderr string            `json:"stderr"`
	Error  string            `json:"error"`
}

// value: one seeded sequence: the system, the ground it boots from (none for an empty home), its steps, and what
// every program that reads the machine read of it at the end.
type sequence struct {
	Seed    uint64              `json:"seed"`
	System  string              `json:"system"`
	Ground  string              `json:"ground"`
	Steps   []step              `json:"steps"`
	Observe map[string][]string `json:"observe"`
}

// value: the words a run is made of beyond those of the cases: options, paths, numbers, and the words a reader of a
// plain object trips on.
var extras = []string{"", "a\x00b", "a\nb", "constructor", "__proto__", "toString", "valueOf", "hasOwnProperty", "-", "--", "/", ".", "..", "0", "1", "443", "8080", "65536", "-1", "zeta", "alpha", "beta", "git", "tailscale", "cron", "ssh", "admin", "root", "http://127.0.0.1:8080", "file:///x", "ext::sh", "https://example.invalid/x.git", "~/x", "$HOME", "gui/501/x", "::ffff:1.2.3.4", "127.0.0.1"}

// value: the processes a sequence may start, each its program, its word and its variables.
var serves = []struct {
	program, word string
	env           map[string]string
}{
	{"tart", "held", map[string]string{"MACHINE": "zeta"}},
	{"tart", "held", map[string]string{"MACHINE": "alpha"}},
	{"tailscale", "signed-in", map[string]string{"NAME": "box.tail0.ts.net"}},
	{"curl", "listening", map[string]string{"ADDRESS": "127.0.0.1", "PORT": "50080", "STATUS": "200"}},
	{"nc", "listening", map[string]string{"ADDRESS": "0.0.0.0", "PORT": "50432"}},
	{"ss", "listening", map[string]string{"ADDRESS": "::ffff:1.2.3.4", "PORT": "50433"}},
	{"lsof", "listening", map[string]string{"ADDRESS": "::1", "PORT": "50434"}},
}

func vocabulary(kit string) []string {
	cases, err := systems.Read(os.DirFS(kit))
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	seen := map[string]bool{}
	for _, c := range cases {
		for _, r := range c.Runs {
			for _, word := range strings.Fields(r.Command) {
				seen[word] = true
			}
		}
	}
	for _, model := range systems.Models() {
		for _, claim := range model.Claims {
			for _, word := range strings.Fields(claim.Shape) {
				seen[word] = true
			}
		}
	}
	for _, word := range extras {
		seen[word] = true
	}
	return slices.Sorted(maps.Keys(seen))
}

func argv(r *rand.Rand, words []string) []string {
	models := systems.Models()
	model := models[r.IntN(len(models))]
	if r.IntN(10) == 0 {
		model = program.Model{Program: []string{"sudo", "unknown", ""}[r.IntN(3)]}
	}
	said := []string{model.Program}
	if len(model.Claims) > 0 && r.IntN(2) == 0 {
		claim := model.Claims[r.IntN(len(model.Claims))]
		if claim.As == program.AsRoot {
			said = []string{"sudo", "-n", model.Program}
		}
		for _, part := range strings.Fields(claim.Shape) {
			if strings.HasPrefix(part, "<") && r.IntN(4) != 0 {
				part = words[r.IntN(len(words))]
			}
			said = append(said, part)
		}
		return said
	}
	for range r.IntN(7) {
		said = append(said, words[r.IntN(len(words))])
	}
	return said
}

func run(seed uint64, words []string, grounds map[string]map[string]string) sequence {
	r := rand.New(rand.NewPCG(seed, 0x5eed))
	system := systems.All()[r.IntN(2)]
	names := append([]string{""}, slices.Sorted(maps.Keys(grounds))...)
	ground := names[r.IntN(len(names))]
	machine := system.Boot(grounds[ground])
	done := sequence{Seed: seed, System: system.Name, Ground: ground}
	for range 1 + r.IntN(8) {
		var s step
		if r.IntN(8) == 0 {
			chosen := serves[r.IntN(len(serves))]
			s = step{Serve: []string{chosen.program, chosen.word}, Env: chosen.env}
			if err := machine.Serve(chosen.program, chosen.word, chosen.env); err != nil {
				s.Error = err.Error()
			}
		} else {
			s = step{Argv: argv(r, words), Stdin: []string{"", "a line\n"}[r.IntN(2)]}
			answer, err := machine.Run(s.Argv, s.Stdin)
			s.Exit, s.Stdout, s.Stderr = answer.Exit, answer.Stdout, answer.Stderr
			if err != nil {
				s.Error = err.Error()
			}
		}
		done.Steps = append(done.Steps, s)
	}
	done.Observe = machine.Observe()
	return done
}

func main() {
	seed := flag.Uint64("seed", 1, "the first seed")
	count := flag.Int("n", 2000, "how many sequences")
	kit := flag.String("kit", "../../systems", "the folder of the fake systems")
	out := flag.String("out", "sequences.jsonl", "where the sequences and the Go kit's answers are written")
	flag.Parse()
	words := vocabulary(*kit)
	grounds, err := systems.Grounds()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	file, err := os.Create(*out)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	written := bufio.NewWriter(file)
	encoder := json.NewEncoder(written)
	for i := range *count {
		if err := encoder.Encode(run(*seed+uint64(i), words, grounds)); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(2)
		}
	}
	if err := written.Flush(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	_ = file.Close()
}
