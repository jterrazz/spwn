package skeleton

import (
	"fmt"
	"io/fs"
	"maps"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"go.yaml.in/yaml/v3"
)

// value: where the command line of the program is declared, generated and proved, each from the folder of a program.
const (
	cliFace        = "cli"
	commandsFile   = "commands.yaml"
	messagesFile   = "messages.yaml"
	storiesFolder  = "specs/stories"
	pendingStories = "pending.txt"
	// value: what a story is: one document of `@jterrazz/test`, the test framework of the command line, which runs a
	// built program and compares what it exits with and prints.
	storySuffix  = ".spec.yaml"
	framework    = "@jterrazz/test"
	CommandsPage = "docs/reference/commands.md"
	// value: the one place of the command line that reads who it prints for, a person or a program, from the stream
	// and from the variables other tools set; nothing else of the face reads the environment.
	readerAdapter = "infrastructure/outbound/terminal"
	// value: the place that writes `--json`: the document a call answered, as it is.
	dataAdapter = "infrastructure/outbound/data"
	// value: the place that asks the engine through its socket, and says when Spwn is not open.
	connector = "infrastructure/outbound/engine"
	// value: the noun of the calls a word that stands alone is: `spwn quit` is `engine.quit`.
	ownNoun     = "engine"
	hiddenGroup = "internal"
)

// value: one command of the program that no extension gives: its words, the group of the help it is listed in, and,
// when it is no call, why. Its call is its name; `also` lists the other calls of its noun it asks, `asks` the calls
// of another noun, each with why, and `inputs` what a command that is no call takes.
type Command struct {
	Name    string            `yaml:"name"`
	Group   string            `yaml:"group"`
	Because string            `yaml:"because"`
	Also    []string          `yaml:"also"`
	Asks    map[string]string `yaml:"asks"`
	Inputs  []Input           `yaml:"inputs"`
	// value: a command that answers while the program is closed.
	Closed bool `yaml:"closed"`
	// value: the command a bare noun is.
	Bare bool `yaml:"bare"`
	// value: a command that is no call and needs a person at a terminal.
	Terminal bool `yaml:"terminal"`
}

// value: one command whose call is not named as it is, with the reason.
type Exception struct {
	Command string `yaml:"command"`
	Call    string `yaml:"call"`
	Because string `yaml:"because"`
}

// value: one sentence the command line says by itself, which no call answers: the status it exits with, and either
// the sentence, word for word, or what it must say while the sentence is not written.
type Message struct {
	ID   string `yaml:"id"`
	Exit int    `yaml:"exit"`
	Says string `yaml:"says"`
	Owed string `yaml:"owed"`
}

// value: one word the command line draws inside what it says, at whatever status it exits with: the word, and what
// it leads.
type Word struct {
	ID    string `yaml:"id"`
	Says  string `yaml:"says"`
	Leads string `yaml:"leads"`
}

type Exit struct {
	Code  int    `yaml:"code"`
	Means string `yaml:"means"`
}

type commandLine struct {
	Commands   []Command   `yaml:"commands"`
	Exceptions []Exception `yaml:"exceptions"`
}

// value: one tone a row or a word may take: its name, which a presenter says, and what it means. The adapter that
// knows who reads turns it into a colour, or into nothing.
type Tone struct {
	Name  string `yaml:"name"`
	Means string `yaml:"means"`
}

type sayings struct {
	Messages []Message `yaml:"messages"`
	Words    []Word    `yaml:"words"`
	Exits    []Exit    `yaml:"exits"`
	Tones    []Tone    `yaml:"tones"`
	// value: the keys of the envelope `--json` answers in, in their order.
	Envelope []Slot `yaml:"envelope"`
}

// value: the groups of the help, in its order: the three spaces, the program itself, what a developer types, and
// the hidden noun a program runs and no person types.
var (
	groups      = []string{"machine", "agent", "os", "spwn", "developer", hiddenGroup}
	groupTitles = map[string]string{"machine": "Machine", "agent": "Agent", "os": "OS", "spwn": "Spwn itself", "developer": "Developer", hiddenGroup: "Hidden"}
)

// value: the words the command line no longer says, as a command or as a noun; and the one command of the accepted
// design this tree does not declare, with why.
var (
	retiredCommands = []string{"help", "version", "shell prompt", "internal prompt", "room", "rooms", "world", "worlds", "station"}
	withheld        = [][]string{{"`spwn internal prompt`", "the record of the day the design was accepted drops it: the header of `spwn use` says what it said"}}
)

// value: the options a mark of a call offers, and the ones every command takes.
var (
	offeredBy = []struct {
		option, when string
		marked       func(offered) bool
	}{
		{"--plan", "a call of the command changes something: `plans`", func(o offered) bool { return o.plans }},
		{"--yes", "a call of the command asks yes or no before it runs: `confirms`", func(o offered) bool { return o.confirms }},
		{"--confirm", "a call of the command asks a name typed before it runs: `names`", func(o offered) bool { return o.names }},
		{"--all-machines", "a call of the command answers for every machine at once: `fans`", func(o offered) bool { return o.fans }},
		{"--watch", "a call of the command answers again at each change: `watches`", func(o offered) bool { return o.watches }},
	}
	everywhere = []string{"--json", "--quiet", "--on", "--help", "--version"}
)

// value: the messages a mark of a call makes a command refuse with.
const (
	notOpen           = "not-open"
	needsConfirmation = "needs-confirmation"
	needsTerminal     = "needs-terminal"
	oneOrAll          = "one-machine-or-all"
)

func (t Tree) program() string {
	for _, zonePath := range t.zonePaths() {
		if t.Zones[zonePath].Program {
			return zonePath
		}
	}
	return ""
}

func (t Tree) face() string { return path.Join(t.program(), cliFace) }

func (t Tree) commandLine() commandLine {
	var declared commandLine
	raw, _ := fs.ReadFile(t.FS, path.Join(t.face(), commandsFile))
	_ = yaml.Unmarshal(raw, &declared)
	return declared
}

func (t Tree) sayings() sayings {
	var declared sayings
	raw, _ := fs.ReadFile(t.FS, path.Join(t.face(), messagesFile))
	_ = yaml.Unmarshal(raw, &declared)
	return declared
}

// value: the call a command is, by its name alone: `spwn <noun> <verb>` is `<noun>.<verb>`, and a word that stands
// alone is a call of the engine.
func named(words string) string {
	noun, verb, two := strings.Cut(words, " ")
	if !two {
		return ownNoun + "." + noun
	}
	return noun + "." + strings.ReplaceAll(verb, " ", "-")
}

func (line commandLine) callOf(command Command) string {
	for _, excepted := range line.Exceptions {
		if excepted.Command == command.Name {
			return excepted.Call
		}
	}
	if command.Because != "" {
		return ""
	}
	return named(command.Name)
}

// value: every call a brick declares, answered or owed, by its name, with the brick that owns it.
func (t Tree) declaredCalls() map[string]string {
	owner := map[string]string{}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		for _, name := range slices.Concat(brick.Publishes.Calls, brick.Publishes.Owed) {
			owner[name] = brickPath
		}
	}
	return owner
}

// value: every call the accepted command line names: the call of each command, the other calls of its noun it asks,
// and the calls of another noun it asks, sorted.
func (t Tree) Commanded() []string {
	line := t.commandLine()
	var named []string
	for _, command := range line.Commands {
		if called := line.callOf(command); called != "" {
			named = append(named, called)
		}
		named = append(named, command.Also...)
		for asked := range command.Asks {
			named = append(named, asked)
		}
	}
	slices.Sort(named)
	return slices.Compact(named)
}

// value: the unit that declares a call: the brick that lists it, or the extension it is named after.
func (t Tree) OwnerOf(name string) string {
	if owner, declared := t.declaredCalls()[name]; declared {
		return owner
	}
	noun, _, _ := strings.Cut(name, ".")
	for _, brickPath := range t.extensions() {
		if t.Bricks[brickPath].Name == noun {
			return brickPath
		}
	}
	return ""
}

// value: whether the declaration of a call says it asks before it runs, and whether it says it answers again at
// each change: what a living unit is held to by what it answers.
func (t Tree) Asks(name string) bool {
	owner := t.Bricks[t.OwnerOf(name)]
	if m := owner.Extension; m != nil {
		return slices.ContainsFunc(m.Commands, func(c Offer) bool { return c.Call == name && (c.Confirms || c.Names) })
	}
	return slices.Contains(slices.Concat(owner.Publishes.Confirms, owner.Publishes.Names), name)
}

// value: the call asks a name or a word typed after `--confirm` before it runs, as its brick declares it.
func (t Tree) Names(name string) bool {
	return slices.Contains(t.Bricks[t.OwnerOf(name)].Publishes.Names, name)
}

// value: the call takes `--yes` before it runs, as its brick declares it.
func (t Tree) Yes(name string) bool {
	return slices.Contains(t.Bricks[t.OwnerOf(name)].Publishes.Confirms, name)
}

func (t Tree) Watches(name string) bool {
	return slices.Contains(t.Bricks[t.OwnerOf(name)].Publishes.Watches, name)
}

// value: the extensions a program lists, the specimen of the proofs excepted.
func (t Tree) listed() []string {
	return slices.DeleteFunc(t.extensions(), func(brickPath string) bool {
		zone := t.Zones[t.Bricks[brickPath].Zone]
		return path.Base(brickPath) == zone.Specimen
	})
}

// value: one command as the command line offers it, whoever declares it: its words, its call, and the marks its
// options and its refusals are derived from.
type offered struct {
	words, group, call, because, state, on string
	// value: the extension that gives it; empty for a command of the program.
	extension string
	also      []string
	excepted  bool
	closed    bool
	bare      bool
	far       bool
	plans     bool
	confirms  bool
	names     bool
	fans      bool
	watches   bool
	terminal  bool
	// value: what the command takes: the inputs of its call, or its own when it is no call.
	inputs []Input
	// value: the failures its call declares it refuses with, as its declaration lists them.
	refuses []string
}

// value: every option of the command that owes a story: the ones its marks offer, then each input that is no
// argument.
func (o offered) flags() []string {
	flags := o.options()
	for _, in := range o.inputs {
		if in.As != "argument" {
			flags = append(flags, "--"+in.Name)
		}
	}
	return flags
}

func (o offered) options() []string {
	var options []string
	for _, offer := range offeredBy {
		if offer.marked(o) {
			options = append(options, offer.option)
		}
	}
	return options
}

func (o offered) refusals() []string {
	var refusals []string
	if !o.closed {
		refusals = append(refusals, notOpen)
	}
	if o.confirms || o.names {
		refusals = append(refusals, needsConfirmation)
	}
	if o.terminal {
		refusals = append(refusals, needsTerminal)
	}
	if o.fans {
		refusals = append(refusals, oneOrAll)
	}
	return refusals
}

// invariant: the commands are one list read from the declarations: the ones of the program from its one file, each
// with the marks of the calls it asks, then the ones each listed extension says in its manifest.
func (t Tree) offers() []offered {
	line := t.commandLine()
	owner := t.declaredCalls()
	var all []offered
	for _, command := range line.Commands {
		o := offered{words: command.Name, group: command.Group, call: line.callOf(command), because: command.Because, also: slices.Concat(command.Also, slices.Sorted(maps.Keys(command.Asks))), closed: command.Closed, bare: command.Bare, terminal: command.Terminal, inputs: command.Inputs}
		o.excepted = o.call != "" && o.call != named(command.Name)
		if o.call != "" {
			o.inputs = t.Bricks[owner[o.call]].Publishes.Inputs[o.call]
		}
		for i, name := range slices.Concat([]string{o.call}, o.also) {
			brickPath, declared := owner[name]
			if !declared {
				continue
			}
			brick := t.Bricks[brickPath]
			p := brick.Publishes
			if i == 0 {
				o.refuses = p.Refuses[name]
				switch {
				case brick.Status != "living":
					o.state = "outline"
				case slices.Contains(p.Owed, name):
					o.state = "owed"
				}
			}
			o.far = o.far || slices.Contains(p.Far, name)
			o.plans = o.plans || slices.Contains(p.Plans, name)
			o.confirms = o.confirms || slices.Contains(p.Confirms, name)
			o.names = o.names || slices.Contains(p.Names, name)
			o.fans = o.fans || slices.Contains(p.Fans, name)
			o.watches = o.watches || slices.Contains(p.Watches, name)
			o.terminal = o.terminal || slices.Contains(p.Terminal, name)
		}
		all = append(all, o)
	}
	for _, brickPath := range t.listed() {
		manifest := t.Bricks[brickPath].Extension
		for _, c := range manifest.Commands {
			noun, verb, _ := strings.Cut(c.Call, ".")
			state := ""
			switch {
			case manifest.Status != "living":
				state = "outline"
			case c.Owed:
				state = "owed"
			}
			all = append(all, offered{words: noun + " " + verb, group: manifest.Space, call: c.Call, state: state, on: c.On, extension: brickPath, bare: c.Bare, far: c.Far, plans: c.Plans, confirms: c.Confirms, names: c.Names, fans: c.Fans, watches: c.Watches, terminal: c.Terminal, inputs: c.Inputs, refuses: c.refused()})
		}
	}
	return all
}

// value: the bricks whose calls never leave this Mac, and the one call that clears what is said of a device.

// value: one run of a story: the words after the name of the program, what it must exit with and what it must print.
type run struct {
	file, command, output string
	exit                  int
	exits                 bool
}

type story struct {
	Description string `yaml:"description"`
	Runs        []struct {
		Command string  `yaml:"command"`
		Exit    *int    `yaml:"exit"`
		Stdout  *string `yaml:"stdout"`
		Stderr  *string `yaml:"stderr"`
	} `yaml:"runs"`
}

// invariant: a story is counted when it has the shape of the framework and asserts something: a description, and
// runs that each hold a command with what it must print: a status alone asserts nothing a person reads. A file named
// as a story that is none is said.
func (t Tree) stories(folder string) (runs []run, files, malformed []string) {
	for _, file := range t.files(folder, func(name string) bool { return strings.HasSuffix(name, storySuffix) }) {
		var told story
		raw, _ := fs.ReadFile(t.FS, file)
		_ = yaml.Unmarshal(raw, &told)
		whole := strings.TrimSpace(told.Description) != "" && len(told.Runs) > 0
		var its []run
		for _, step := range told.Runs {
			whole = whole && strings.TrimSpace(step.Command) != "" && (step.Stdout != nil || step.Stderr != nil)
			one := run{file: file, command: strings.Join(strings.Fields(step.Command), " ")}
			if step.Exit != nil {
				one.exit, one.exits = *step.Exit, true
			}
			for _, printed := range []*string{step.Stdout, step.Stderr} {
				if printed != nil {
					one.output += *printed + "\n"
				}
			}
			its = append(its, one)
		}
		if !whole {
			malformed = append(malformed, file)
			continue
		}
		files = append(files, file)
		runs = append(runs, its...)
	}
	return runs, files, malformed
}

func (t Tree) pending(file string) []string {
	raw, _ := fs.ReadFile(t.FS, file)
	return slices.DeleteFunc(strings.Split(strings.TrimSpace(string(raw)), "\n"), func(line string) bool { return line == "" })
}

// value: one thing that owes a story, as a line of a pending list writes it, and what makes a run tell it.
type owing struct {
	line string
	told func(run) bool
}

// invariant: a run tells a command when it asserts what the command prints: a status alone is told by any command.
func runs(words string) func(run) bool {
	return func(r run) bool {
		return strings.TrimSpace(r.output) != "" && (r.command == words || strings.HasPrefix(r.command, words+" "))
	}
}

func (r run) takes(option string) bool {
	return slices.ContainsFunc(strings.Fields(r.command), func(word string) bool { return word == option || strings.HasPrefix(word, option+"=") })
}

// value: the slot of a sentence the command line fills with the name the program answers to.
const programSlot = "{program}"

// invariant: a sentence is told word for word, its slot `{program}` by one name of a program.
func (r run) says(message Message) bool {
	sentence := strings.ReplaceAll(regexp.QuoteMeta(message.Says), regexp.QuoteMeta(programSlot), `[a-z][a-z0-9-]*`)
	return message.Says != "" && r.exits && r.exit == message.Exit && regexp.MustCompile(sentence).MatchString(r.output)
}

// invariant: what owes a story is derived, never listed: each command, each option a mark offers it or its call
// takes, each refusal a mark makes it give, then each message, each exit status, each option every command takes,
// each failure a call declares and each finding a check answers. A failure and a finding are told by their sentence,
// read by a person: a run that takes no `--json`, prints the words, and for a failure exits with its status. A
// living extension answers for its own on its own list; an outline owes nothing yet.
func (t Tree) owes() map[string][]owing {
	owed := map[string][]owing{}
	messages := map[string]Message{}
	said := t.sayings()
	for _, message := range said.Messages {
		messages[message.ID] = message
	}
	own := path.Join(t.face(), storiesFolder, pendingStories)
	for _, o := range t.offers() {
		list := own
		if o.extension != "" {
			if t.Bricks[o.extension].Status != "living" {
				continue
			}
			list = path.Join(o.extension, storiesFolder, pendingStories)
		}
		of := runs(o.words)
		owed[list] = append(owed[list], owing{"command " + o.words, of})
		for _, option := range o.flags() {
			owed[list] = append(owed[list], owing{"option " + o.words + " " + option, func(r run) bool { return of(r) && r.takes(option) }})
		}
		for _, id := range o.refusals() {
			message := messages[id]
			owed[list] = append(owed[list], owing{"refusal " + o.words + " " + id, func(r run) bool { return of(r) && r.says(message) }})
		}
	}
	for _, message := range said.Messages {
		owed[own] = append(owed[own], owing{"message " + message.ID, func(r run) bool { return r.says(message) }})
	}
	for _, word := range said.Words {
		owed[own] = append(owed[own], owing{"word " + word.ID, func(r run) bool {
			return word.Says != "" && !r.takes("--json") && strings.Contains(r.output, word.Says)
		}})
	}
	for _, exit := range said.Exits {
		owed[own] = append(owed[own], owing{"exit " + strconv.Itoa(exit.Code), func(r run) bool { return r.exits && r.exit == exit.Code }})
	}
	for _, option := range everywhere {
		owed[own] = append(owed[own], owing{"option " + option, func(r run) bool { return r.takes(option) }})
	}
	engine := t.declaredSentences()
	for _, failure := range engine.failures {
		owed[failure.list] = append(owed[failure.list], owing{"failure " + failure.code, func(r run) bool {
			return failure.sentence != "" && failure.repair != "" && !r.takes("--json") && r.exits && r.exit == failure.exit &&
				strings.Contains(r.output, failure.sentence) && strings.Contains(r.output, failure.repair)
		}})
	}
	for _, finding := range engine.findings {
		owed[finding.list] = append(owed[finding.list], owing{"finding " + finding.sentence, func(r run) bool {
			return !r.takes("--json") && finding.printed.MatchString(r.output)
		}})
	}
	return owed
}

// value: where each thing that owes a story stands, list by list: the story that tells it, a line of the pending
// list, or nothing.
type standing struct {
	teller  string
	pending bool
}

func (t Tree) standings() (map[string]map[string]standing, map[string][]string) {
	stand := map[string]map[string]standing{}
	said := map[string][]string{}
	engine := t.declaredSentences()
	for list, owes := range t.owes() {
		folder := path.Dir(list)
		told, files, malformed := t.stories(folder)
		waiting := t.pending(list)
		stand[list] = map[string]standing{}
		tells := map[string]bool{}
		for _, owed := range owes {
			at := standing{pending: slices.Contains(waiting, owed.line)}
			for _, r := range told {
				if owed.told(r) {
					tells[r.file] = true
					if at.teller == "" {
						at.teller = r.file
					}
				}
			}
			stand[list][owed.line] = at
		}
		for _, file := range malformed {
			said[list] = append(said[list], fmt.Sprintf("%s: is no story: a story is a document of `%s`, a `description` and `runs`, each a `command` with what it must print, since a status alone tells nothing", file, framework))
		}
		for _, file := range files {
			if !tells[file] {
				said[list] = append(said[list], fmt.Sprintf("%s: tells nothing that is owed: no command, option, refusal, message, exit or failure declared is in its runs", file))
			}
		}
		for _, r := range told {
			for _, failure := range engine.failures {
				if !r.takes("--json") && strings.Contains(r.output, failure.code) {
					said[list] = append(said[list], fmt.Sprintf("%s: `%s` prints the code %s and takes no `--json`: a person reads the sentence of a failure and its repair, and the code is what a program matches", r.file, r.command, failure.code))
				}
			}
		}
		for _, line := range waiting {
			if _, known := stand[list][line]; !known {
				said[list] = append(said[list], fmt.Sprintf("%s: says `%s`, which nothing owes: a line is what the page of the commands shows as pending", list, line))
			}
		}
	}
	return stand, said
}

// value: what waits for its story, list by list, in the order it is owed: what a pending list holds the day it is
// written.
func (t Tree) Pending() map[string][]string {
	waiting := map[string][]string{}
	stand, _ := t.standings()
	for list, owes := range t.owes() {
		for _, owed := range owes {
			if stand[list][owed.line].teller == "" && !slices.Contains(waiting[list], owed.line) {
				waiting[list] = append(waiting[list], owed.line)
			}
		}
	}
	return waiting
}

// value: what does input and output in the standard library, by import and by word.

// value: a text written in code, between quotes of either kind; and a word of a sentence.
var (
	spoken = regexp.MustCompile(`^[A-Za-z][A-Za-z'-]*[.,:;!?]?$`)
)

// value: whether a text is a sentence: three words, or two that open with a capital. The tag of a field is none.
func sentence(text string) bool {
	if len(text) < 2 || strings.Contains(text, `:"`) {
		return false
	}
	words := 0
	for _, word := range strings.Fields(text[1 : len(text)-1]) {
		if spoken.MatchString(word) {
			words++
		}
	}
	first := []rune(strings.TrimSpace(text[1 : len(text)-1]))
	return words >= 3 || words >= 2 && len(first) > 0 && unicode.IsUpper(first[0])
}

func yes(is bool) string {
	if is {
		return "yes"
	}
	return ""
}

func ticked(words []string) string {
	ticks := make([]string, len(words))
	for i, word := range words {
		ticks[i] = "`" + word + "`"
	}
	return strings.Join(ticks, ", ")
}

// value: the page of the commands, generated: every command by group with its call, where it reaches, its options,
// its refusals and how many of its stories are told; then every table the command line is derived from.
func Commands(t Tree) string {
	stand, _ := t.standings()
	own := path.Join(t.face(), storiesFolder, pendingStories)
	told := func(list string, lines ...string) string {
		done, waits := 0, 0
		for _, line := range lines {
			switch at := stand[list][line]; {
			case at.teller != "":
				done++
			case at.pending:
				waits++
			}
		}
		switch {
		case len(lines) == 1 && done == 1:
			return "told"
		case len(lines) == 1 && waits == 1:
			return "pending"
		case len(lines) == 1:
			return "none"
		}
		return fmt.Sprintf("%d of %d", done, len(lines))
	}
	offers := t.offers()
	var page strings.Builder
	page.WriteString("# The commands\n\nGenerated by `make skeleton-generate` from `" + path.Join(t.face(), commandsFile) + "`, the calls every brick declares and the manifest of every extension a program lists; never edited by hand.\n\n")
	page.WriteString("A command is its call, name for name: `spwn <noun> <verb>` is the call `<noun>.<verb>`, and a word that stands alone is a call of the engine. A call written plain is answered; `(owed)` is declared by a living unit and not written; `(outline)` is declared by an outline. A command runs on this Mac unless a call of it is marked far. What it takes is what its call takes, as the unit that owns the call declares it: an argument between angle brackets, an option with what it holds, what is not required between square brackets; the desktop app draws the fields of the same call from the same declaration. Its options and its refusals are derived from the marks of its calls. A story is a document of `" + framework + "` (`*" + storySuffix + "`) that crosses the built program; the last column counts what is told among what the command owes: itself, each option and each refusal.\n")
	counts := map[bool]int{}
	for _, group := range groups {
		var rows [][]string
		for _, o := range offers {
			if o.group != group {
				continue
			}
			counts[o.extension != ""]++
			name := "`spwn " + o.words + "`"
			if noun, _, two := strings.Cut(o.words, " "); o.bare && two {
				name += ", `spwn " + noun + "`"
			}
			is := "none: " + o.because
			if o.call != "" {
				is = "`" + o.call + "`"
				if o.state != "" {
					is += " (" + o.state + ")"
				}
				if o.excepted {
					is += ", excepted"
				}
				if len(o.also) > 0 {
					is += "; also " + ticked(o.also)
				}
			}
			where := "this Mac"
			switch {
			case o.extension != "" && o.far:
				where = "a " + o.on + ", of a paired Mac too"
			case o.extension != "":
				where = "a " + o.on + " of this Mac"
			case o.far:
				where = "a paired Mac too"
			}
			list, owes := own, []string{"command " + o.words}
			if o.extension != "" {
				list = path.Join(o.extension, storiesFolder, pendingStories)
			}
			for _, option := range o.flags() {
				owes = append(owes, "option "+o.words+" "+option)
			}
			for _, id := range o.refusals() {
				owes = append(owes, "refusal "+o.words+" "+id)
			}
			stories := told(list, owes...)
			if o.extension != "" && o.state == "outline" {
				stories = "not owed yet"
			}
			rows = append(rows, []string{name, is, where, usage(o.inputs), ticked(o.options()), ticked(slices.Concat(o.refuses, o.refusals())), yes(o.closed), stories})
		}
		if len(rows) == 0 {
			continue
		}
		page.WriteString("\n## " + groupTitles[group] + "\n\n")
		if group == hiddenGroup {
			page.WriteString("A program runs these and no person types them: `spwn --help` lists none. Each starts a process or carries a stream; none is a call of the engine, so nothing reaches one through the gateway.\n\n")
		}
		page.WriteString(table([]string{"Command", "Call", "Reaches", "Takes", "Options", "Refuses with", "Closed", "Stories"}, rows))
	}
	fmt.Fprintf(&page, "\n%d commands: %d of the program, %d given by extensions.\n", counts[false]+counts[true], counts[false], counts[true])
	page.WriteString("\n## Accepted and not declared\n\n")
	page.WriteString(table([]string{"Command", "Because"}, withheld))
	line := t.commandLine()
	page.WriteString("\n## The commands whose call has another name\n\nEvery other command is its call, name for name.\n\n")
	var rows [][]string
	for _, excepted := range line.Exceptions {
		rows = append(rows, []string{"`spwn " + excepted.Command + "`", "`" + excepted.Call + "`", excepted.Because})
	}
	page.WriteString(table([]string{"Command", "Call", "Because"}, rows))
	page.WriteString("\n## The calls no command is\n\n")
	rows = nil
	for _, brickPath := range t.brickPaths() {
		p := t.Bricks[brickPath].Publishes
		for _, name := range slices.Sorted(maps.Keys(p.Uncommanded)) {
			rows = append(rows, []string{"`" + name + "`", "`" + brickPath + "`", p.Uncommanded[name]})
		}
	}
	page.WriteString(table([]string{"Call", "Of", "Asked by"}, rows))
	page.WriteString("\n## The options\n\nNo command declares one of these: a mark of a call offers it. What a command takes beside them is the inputs of its call, in the column `Takes`.\n\n")
	rows = nil
	for _, option := range everywhere {
		rows = append(rows, []string{"`" + option + "`", "every command", told(own, "option "+option)})
	}
	for _, offer := range offeredBy {
		rows = append(rows, []string{"`" + offer.option + "`", offer.when, "per command"})
	}
	page.WriteString(table([]string{"Option", "Offered when", "Story"}, rows))
	sayings := t.sayings()
	page.WriteString("\n## The messages of the command line\n\nWhat the command line says by itself, from `" + path.Join(t.face(), messagesFile) + "`: the sentence word for word, `" + programSlot + "` standing for the name the program answers to, or what it must say while the sentence is owed. A refusal of a command is one of these, told once per command that gives it.\n\n")
	rows = nil
	for _, message := range sayings.Messages {
		says := message.Says
		if says == "" {
			says = "(owed) " + message.Owed
		}
		rows = append(rows, []string{"`" + message.ID + "`", strconv.Itoa(message.Exit), says, told(own, "message "+message.ID)})
	}
	page.WriteString(table([]string{"Message", "Exit", "Says", "Story"}, rows))
	if len(sayings.Words) > 0 {
		page.WriteString("\n## The words of the command line\n\nWhat the command line draws inside what it says, at whatever status it exits with: the word, and what it leads.\n\n")
		rows = nil
		for _, word := range sayings.Words {
			rows = append(rows, []string{"`" + word.ID + "`", word.Says, word.Leads, told(own, "word "+word.ID)})
		}
		page.WriteString(table([]string{"Word", "Says", "Leads", "Story"}, rows))
	}
	page.WriteString("\n## The exit statuses\n\n")
	rows = nil
	for _, exit := range sayings.Exits {
		rows = append(rows, []string{strconv.Itoa(exit.Code), exit.Means, told(own, "exit "+strconv.Itoa(exit.Code))})
	}
	page.WriteString(table([]string{"Status", "Means", "Story"}, rows))
	page.WriteString("\n## The tones\n\nA row is given a tone, never a colour: a presenter names one of these, and the one adapter that knows who reads turns it into a colour, or into nothing.\n\n")
	rows = nil
	for _, tone := range sayings.Tones {
		rows = append(rows, []string{"`" + tone.Name + "`", tone.Means})
	}
	page.WriteString(table([]string{"Tone", "Means"}, rows))
	engine := t.declaredSentences()
	page.WriteString("\n## The sentences of the engine\n\nEvery other sentence a person reads is a failure a call declares, with what happened and its repair, or a finding a check answers. Its owner is the unit whose code declares it, and it owes a story like a message: a run that takes no `--json`, prints the sentence word for word and exits with the status of its type. A person never reads a code: the code is what a program matches, and `--json` alone carries it.\n\n")
	rows = nil
	for _, failure := range engine.failures {
		rows = append(rows, []string{"`" + failure.code + "`", failure.sentence, strconv.Itoa(failure.exit), "`" + failure.unit + "`", told(failure.list, "failure "+failure.code)})
	}
	page.WriteString(table([]string{"Failure", "Says", "Exit", "Declared by", "Story"}, rows))
	page.WriteString("\n## The findings\n\nWhat a check says needs the owner, read from the code that forms it: `" + gap + "` stands for what is computed. A finding is told by a run that prints the sentence.\n\n")
	rows = nil
	for _, finding := range engine.findings {
		rows = append(rows, []string{finding.sentence, "`" + finding.unit + "`", told(finding.list, "finding "+finding.sentence)})
	}
	page.WriteString(table([]string{"Finding", "Declared by", "Story"}, rows))
	return page.String()
}
