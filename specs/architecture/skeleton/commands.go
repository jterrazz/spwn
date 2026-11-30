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

// value: what a call of an extension may act on.
var targets = []string{"machine", "device", "agent", "project"}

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

func wordsOf(name string) string {
	noun, verb, _ := strings.Cut(name, ".")
	if noun == ownNoun {
		return verb
	}
	return noun + " " + verb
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

// invariant: a command is its call, name for name, and a call is commanded. A command of the program is the call its
// words name, one a brick declares; it is another only by an exception that says why, and none only when it says why.
// A call a brick declares is the name of a command, or says who asks it instead.
func (t Tree) commanded() []string {
	var v []string
	file := path.Join(t.face(), commandsFile)
	line := t.commandLine()
	owner := t.declaredCalls()
	is := map[string]string{}
	asked := map[string]bool{}
	seen := map[string]bool{}
	for _, command := range line.Commands {
		noun, _, _ := strings.Cut(command.Name, " ")
		hidden := command.Group == hiddenGroup
		call := line.callOf(command)
		switch {
		case seen[command.Name]:
			v = append(v, fmt.Sprintf("%s: declares `%s` twice", file, command.Name))
		case !slices.Contains(groups, command.Group):
			v = append(v, fmt.Sprintf("%s: `%s` is in the group %q, which is not one of %v", file, command.Name, command.Group, groups))
		case slices.Contains(retiredCommands, command.Name) || slices.Contains(retiredCommands, noun):
			v = append(v, fmt.Sprintf("%s: `%s` is a word the command line no longer says", file, command.Name))
		case (noun == hiddenGroup) != hidden:
			v = append(v, fmt.Sprintf("%s: `%s`: what a program runs and no person types is under the one noun `%s`, in the group of that name", file, command.Name, hiddenGroup))
		case hidden && (call != "" || len(command.Also) > 0 || len(command.Asks) > 0):
			v = append(v, fmt.Sprintf("%s: `%s` asks a call: a hidden command starts a process and is no call of the engine, so it says under `because` what it starts", file, command.Name))
		case call != "" && owner[call] == "":
			v = append(v, fmt.Sprintf("%s: `%s` is the call %s, which no brick declares: declare it, except it with its reason, or say under `because` why it is no call", file, command.Name, call))
		case call != "" && is[call] != "":
			v = append(v, fmt.Sprintf("%s: `%s` and `%s` are both the call %s", file, is[call], command.Name, call))
		}
		seen[command.Name] = true
		if call != "" && is[call] == "" {
			is[call] = command.Name
		}
		own, _, _ := strings.Cut(call, ".")
		for _, name := range command.Also {
			switch other, _, _ := strings.Cut(name, "."); {
			case owner[name] == "":
				v = append(v, fmt.Sprintf("%s: `%s` also asks %s, which no brick declares", file, command.Name, name))
			case call == "" || other != own:
				v = append(v, fmt.Sprintf("%s: `%s` also asks %s, a call of another noun: beside its own call a command asks the calls of its noun alone, and says under `asks` why it asks another", file, command.Name, name))
			default:
				asked[name] = true
			}
		}
		for _, name := range slices.Sorted(maps.Keys(command.Asks)) {
			switch other, _, _ := strings.Cut(name, "."); {
			case owner[name] == "":
				v = append(v, fmt.Sprintf("%s: `%s` asks %s, which no brick declares", file, command.Name, name))
			case strings.TrimSpace(command.Asks[name]) == "":
				v = append(v, fmt.Sprintf("%s: `%s` asks %s, a call of another noun, and does not say why", file, command.Name, name))
			case call != "" && other == own:
				v = append(v, fmt.Sprintf("%s: `%s` asks %s with a reason, and it is a call of its own noun: it goes under `also`", file, command.Name, name))
			}
		}
	}
	for _, excepted := range line.Exceptions {
		switch {
		case !seen[excepted.Command]:
			v = append(v, fmt.Sprintf("%s: excepts `%s`, which is no command", file, excepted.Command))
		case strings.TrimSpace(excepted.Because) == "":
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s and does not say why", file, excepted.Command, excepted.Call))
		case excepted.Call == named(excepted.Command):
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s, the name it has already", file, excepted.Command, excepted.Call))
		case seen[wordsOf(excepted.Call)]:
			v = append(v, fmt.Sprintf("%s: excepts `%s` as %s, which `%s` is already", file, excepted.Command, excepted.Call, wordsOf(excepted.Call)))
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		for _, name := range p.Owed {
			switch {
			case brick.Status != "living":
				v = append(v, fmt.Sprintf("%s: owes %s: an outline says every call it will give under `calls`; `owed` is what a living brick does not answer yet", declaration, name))
			case slices.Contains(p.Calls, name):
				v = append(v, fmt.Sprintf("%s: owes %s, which it answers", declaration, name))
			}
		}
		for _, name := range slices.Concat(p.Calls, p.Owed) {
			why, excused := p.Uncommanded[name]
			reached := is[name] != "" || asked[name]
			switch {
			case strings.HasPrefix(name, hiddenGroup+"."):
				v = append(v, fmt.Sprintf("%s: declares %s: `%s` is the hidden noun of the command line, and no call", declaration, name, hiddenGroup))
			case reached && excused:
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, and one does", declaration, name))
			case !reached && !excused:
				v = append(v, fmt.Sprintf("%s: declares %s, and no command of %s is `%s`: name a command so, except one with its reason, or say under `uncommanded` who asks it", declaration, name, file, wordsOf(name)))
			case excused && strings.TrimSpace(why) == "":
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, and not who asks it", declaration, name))
			}
		}
		for _, name := range slices.Sorted(maps.Keys(p.Uncommanded)) {
			if !slices.Contains(slices.Concat(p.Calls, p.Owed), name) {
				v = append(v, fmt.Sprintf("%s: says no command reaches %s, which it does not declare", declaration, name))
			}
		}
	}
	return v
}

// invariant: a word of the command line has one owner. An extension is never named as a word the program says
// already, alone or as a noun, nor as the hidden noun, and gives calls under its own name alone; a brick is never
// named as a noun whose calls another gives, nor as a word that stands alone and is not its own.
func (t Tree) shadowed() []string {
	var v []string
	alone := map[string]bool{}
	nouns := map[string]string{}
	for _, command := range t.commandLine().Commands {
		noun, _, two := strings.Cut(command.Name, " ")
		switch {
		case !two:
			alone[noun] = true
		case command.Group != hiddenGroup && nouns[noun] == "":
			nouns[noun] = command.Name
		}
	}
	givers := map[string][]string{}
	for call, brickPath := range t.declaredCalls() {
		noun, _, _ := strings.Cut(call, ".")
		if !slices.Contains(givers[noun], brickPath) {
			givers[noun] = append(givers[noun], brickPath)
		}
	}
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		name := brick.Name
		if m := brick.Extension; m != nil {
			file := brickPath + "/extension.yaml"
			switch {
			case slices.Contains(retiredCommands, name):
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line no longer says", file, name))
			case name == hiddenGroup:
				v = append(v, fmt.Sprintf("%s: is named `%s`, the hidden noun of the command line", file, name))
			case alone[name]:
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, name))
			case nouns[name] != "":
				v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, nouns[name]))
			}
			given := slices.Clone(m.Calls)
			for _, c := range m.Commands {
				given = append(given, c.Call)
			}
			slices.Sort(given)
			for _, call := range slices.Compact(given) {
				if !strings.HasPrefix(call, name+".") {
					v = append(v, fmt.Sprintf("%s: gives the call %s: an extension adds a command under its own noun, `%s`, and no other", file, call, name))
				}
			}
			continue
		}
		if brick.Zone == kernel || t.Zones[brick.Zone].Program {
			continue
		}
		file := brickPath + "/" + brick.Declaration()
		gives := slices.Contains(givers[name], brickPath)
		slices.Sort(givers[name])
		switch {
		case slices.Contains(retiredCommands, name):
			v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line no longer says", file, name))
		case name == hiddenGroup:
			v = append(v, fmt.Sprintf("%s: is named `%s`, the hidden noun of the command line", file, name))
		case len(givers[name]) > 0 && !gives:
			v = append(v, fmt.Sprintf("%s: is named `%s`, the noun of calls %s gives, and gives none of them", file, name, strings.Join(givers[name], ", ")))
		case alone[name] && !gives:
			v = append(v, fmt.Sprintf("%s: is named `%s`, a word the command line says already: `spwn %s`", file, name, name))
		}
	}
	return v
}

// invariant: an extension says how each of its calls is commanded, in its manifest and nowhere else: one entry per
// call it gives or owes, with what the call acts on. Nothing of a command of an extension is written in the laws.
func (t Tree) machinery() []string {
	var v []string
	nouns := t.listedNouns()
	for _, brickPath := range t.extensions() {
		manifest := t.Bricks[brickPath].Extension
		file := brickPath + "/extension.yaml"
		said := map[string]bool{}
		bare := ""
		for _, c := range manifest.Commands {
			gives := slices.Contains(manifest.Calls, c.Call)
			switch {
			case said[c.Call]:
				v = append(v, fmt.Sprintf("%s: says twice how %s is commanded", file, c.Call))
			case gives && c.Owed:
				v = append(v, fmt.Sprintf("%s: owes %s, which it gives", file, c.Call))
			case !gives && !c.Owed:
				v = append(v, fmt.Sprintf("%s: says how %s is commanded, and does not give it: a call it will give is marked `owed`", file, c.Call))
			}
			said[c.Call] = true
			if !slices.Contains(targets, c.On) {
				v = append(v, fmt.Sprintf("%s: does not say what %s acts on: one of %v", file, c.Call, targets))
			} else if !nouns[c.On+"s"] {
				v = append(v, fmt.Sprintf("%s: says %s acts on `%s`, and nothing declares the call %ss.list: what a call acts on is a thing the program lists", file, c.Call, c.On, c.On))
			}
			if c.Fans && (!c.Far || c.On != "machine") {
				v = append(v, fmt.Sprintf("%s: %s answers for every machine, and is not a call for a machine marked `far`: every machine is the ones of the paired Macs too", file, c.Call))
			}
			if c.Watches && c.Plans {
				v = append(v, fmt.Sprintf("%s: %s answers again at each change and is marked `plans`: a watch changes nothing", file, c.Call))
			}
			if (c.Confirms || c.Names) && !c.Plans {
				v = append(v, fmt.Sprintf("%s: %s asks before it runs and does not change anything: what asks is marked `plans`", file, c.Call))
			}
			if c.Bare && bare != "" {
				v = append(v, fmt.Sprintf("%s: says %s and %s are both its bare noun", file, bare, c.Call))
			}
			if c.Bare {
				bare = c.Call
			}
		}
		for _, call := range manifest.Calls {
			if !said[call] {
				v = append(v, fmt.Sprintf("%s: gives %s and does not say how it is commanded", file, call))
			}
		}
	}
	return v
}

// invariant: an option is offered by a mark of its call, and a mark is checked against the others: a mark names a
// call the brick declares, what asks before it runs changes something, a watch changes nothing, and what answers for
// every machine is reached from a paired Mac too.
func (t Tree) optioned() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if brick.Extension != nil {
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		for _, mark := range []struct {
			does  string
			calls []string
		}{
			{"asks before it runs", p.Confirms}, {"asks a name typed", p.Names}, {"answers for every machine", p.Fans},
			{"answers again at each change", p.Watches}, {"needs a person at a terminal", p.Terminal},
		} {
			for _, name := range mark.calls {
				if !slices.Contains(all, name) {
					v = append(v, fmt.Sprintf("%s: says %s %s, and does not declare it", declaration, name, mark.does))
				}
			}
		}
		asking := slices.Concat(p.Confirms, p.Names)
		slices.Sort(asking)
		for _, name := range slices.Compact(asking) {
			if !slices.Contains(p.Plans, name) {
				v = append(v, fmt.Sprintf("%s: %s asks before it runs and is not under `plans`: what asks changes something", declaration, name))
			}
		}
		for _, name := range p.Watches {
			if slices.Contains(p.Plans, name) {
				v = append(v, fmt.Sprintf("%s: %s answers again at each change and is under `plans`: a watch changes nothing", declaration, name))
			}
		}
		for _, name := range p.Fans {
			if !slices.Contains(p.Far, name) {
				v = append(v, fmt.Sprintf("%s: %s answers for every machine and is not under `far`: every machine is the ones of the paired Macs too", declaration, name))
			}
		}
	}
	return v
}

// value: the bricks whose calls never leave this Mac, and the one call that clears what is said of a device.
var (
	hereAlone     = []string{"device", "vault", "memory", "permissions"}
	clearedAtHome = "needs.clear"
)

// invariant: a call is local unless its declaration marks it. What a paired Mac may ask is the list `far` of a
// brick, name by name, or the mark `far` of a command of an extension; what keeps the keys, the secrets, the
// consents and the memory of this Mac is never on it, a device never clears what is said of itself, and what an
// extension says acts on this Mac is answered to this Mac alone.
func (t Tree) reach() []string {
	var v []string
	for _, brickPath := range t.brickPaths() {
		brick := t.Bricks[brickPath]
		if m := brick.Extension; m != nil {
			for _, c := range m.Commands {
				if c.Far && c.On == "device" {
					v = append(v, fmt.Sprintf("%s/extension.yaml: marks %s as reached from a paired Mac, and it acts on a device: what acts on this Mac is answered to this Mac alone", brickPath, c.Call))
				}
			}
			continue
		}
		declaration := brickPath + "/" + brick.Declaration()
		p := brick.Publishes
		all := slices.Concat(p.Calls, p.Owed)
		for _, name := range p.Far {
			switch {
			case !slices.Contains(all, name):
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac, and does not declare it", declaration, name))
			case slices.Contains(hereAlone, brick.Name):
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac: a call of `%s` is answered to this Mac alone", declaration, name, brick.Name))
			case name == clearedAtHome:
				v = append(v, fmt.Sprintf("%s: marks %s as reached from a paired Mac: a device never clears what is said of itself", declaration, name))
			}
		}
		for _, name := range p.Plans {
			if !slices.Contains(all, name) {
				v = append(v, fmt.Sprintf("%s: says %s can be planned, and does not declare it", declaration, name))
			}
		}
	}
	return v
}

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

// invariant: every command, option, refusal and sentence has a story, or a line of a pending list that only
// shrinks. What has neither is refused, and so is a line whose story is told, a line nothing owes, a story that
// asserts nothing and a story that tells nothing owed.
func (t Tree) storied() []string {
	var v []string
	stand, said := t.standings()
	owed := t.owes()
	for _, list := range slices.Sorted(maps.Keys(owed)) {
		done := map[string]bool{}
		for _, owes := range owed[list] {
			at := stand[list][owes.line]
			switch {
			case done[owes.line]:
			case at.teller == "" && !at.pending:
				v = append(v, fmt.Sprintf("%s: `%s` has no story and no line here: a story of `%s` tells it under %s, or it waits on this list", list, owes.line, framework, path.Dir(list)))
			case at.teller != "" && at.pending:
				v = append(v, fmt.Sprintf("%s: `%s` is pending, and %s tells it: the pending list only shrinks", list, owes.line, at.teller))
			}
			done[owes.line] = true
		}
		v = append(v, said[list]...)
	}
	file := path.Join(t.face(), messagesFile)
	sayings := t.sayings()
	ids := map[string]bool{}
	for _, message := range sayings.Messages {
		if ids[message.ID] {
			v = append(v, fmt.Sprintf("%s: declares the message %s twice: a sentence has one owner", file, message.ID))
		}
		ids[message.ID] = true
		if !slices.ContainsFunc(sayings.Exits, func(exit Exit) bool { return exit.Code == message.Exit }) {
			v = append(v, fmt.Sprintf("%s: the message %s exits with %d, which is no status the command line declares", file, message.ID, message.Exit))
		}
	}
	for _, word := range sayings.Words {
		if ids[word.ID] {
			v = append(v, fmt.Sprintf("%s: declares the word %s twice, or as a message too: a word has one owner", file, word.ID))
		}
		ids[word.ID] = true
	}
	missing := map[string]bool{}
	for _, o := range t.offers() {
		for _, id := range o.refusals() {
			if !ids[id] && !missing[id] {
				missing[id] = true
				v = append(v, fmt.Sprintf("%s: declares no message %s, which `%s` refuses with", file, id, o.words))
			}
		}
	}
	return v
}

// invariant: a row is given a tone, never a colour. The tones are one closed list of the command line, each with
// what it means; a presenter names one, and the adapter that knows who reads is the one place that turns it into an
// escape of the terminal, or into nothing.
func (t Tree) toned() []string {
	var v []string
	file := path.Join(t.face(), messagesFile)
	tones := t.sayings().Tones
	if len(tones) == 0 {
		v = append(v, fmt.Sprintf("%s: declares no tone: the tones a row may take are one closed list, each with what it means", file))
	}
	seen := map[string]bool{}
	for _, tone := range tones {
		switch {
		case !inputName.MatchString(tone.Name) || seen[tone.Name]:
			v = append(v, fmt.Sprintf("%s: the tone %q is not one lowercase name, or is declared twice", file, tone.Name))
		case strings.TrimSpace(tone.Means) == "":
			v = append(v, fmt.Sprintf("%s: the tone %s does not say what it means", file, tone.Name))
		}
		seen[tone.Name] = true
	}
	face := t.face()
	for _, file := range t.files(face, isGo) {
		if t.proof(file) || strings.HasPrefix(file, path.Join(face, readerAdapter)+"/") {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, named := range tonePicked.FindAllSubmatch(raw, -1) {
			if !seen[string(named[1])] {
				v = append(v, fmt.Sprintf("%s: gives a row the tone %q, which is none the command line declares", file, named[1]))
			}
		}
		if escape.Match(raw) {
			v = append(v, fmt.Sprintf("%s: writes an escape of the terminal: what draws names a tone, and %s alone turns it into a colour", file, readerAdapter))
		}
	}
	return v
}

// value: an escape of the terminal, written as code writes it or as the byte itself.
// value: a tone as a presenter gives it to a row.
var tonePicked = regexp.MustCompile(`Tone:\s*"([^"]*)"`)

var escape = regexp.MustCompile(`\\x1[bB]|\\033|\\u001[bB]|\\e\[|\x1b`)

// invariant: the command line is drawn apart from what it asks. A presenter imports no call and no command: it is
// handed the documents of a contract, or a page of the kernel, the blocks every face draws, and nothing else of a
// brick or an extension. The generic UI imports nothing of this tree at all, and so knows no noun.
func (t Tree) presented() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(face+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		generic := strings.HasPrefix(file, face+"/presentation/ui/")
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			switch {
			case !isLocal:
			case generic:
				v = append(v, fmt.Sprintf("%s: imports %s: the generic UI of the command line knows no noun, and imports nothing of this tree", file, inside))
			case inside == kernel+"/call" || inside == kernel+"/command":
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter imports no call; it is handed a document and answers what is drawn", file, inside))
			case strings.HasPrefix(inside+"/", face+"/"):
			case inside == pageBrick:
			case !strings.Contains("/"+inside+"/", "/contract/"):
				v = append(v, fmt.Sprintf("%s: imports %s: a presenter is handed the documents of a contract, and nothing else of a brick or an extension", file, inside))
			}
		}
	}
	return v
}

// invariant: a command crosses its face one way: its words are parsed, its call is asked through a port, its
// document is handed to a presenter, and an adapter draws what the presenter said. So what parses and asks knows
// neither what draws nor what reaches out, what draws knows neither, an adapter knows the generic UI and no
// presenter, and what reaches out is never started by what comes in.
func (t Tree) flow() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(face, isGo) {
		if t.proof(file) {
			continue
		}
		from := strings.TrimPrefix(file, face+"/")
		for _, imported := range t.imports(file) {
			inside, isLocal := local(imported)
			to, within := strings.CutPrefix(inside+"/", face+"/")
			if !isLocal || !within {
				continue
			}
			switch {
			case strings.HasPrefix(from, "application/") && (strings.HasPrefix(to, "presentation/") || strings.HasPrefix(to, "infrastructure/")):
				v = append(v, fmt.Sprintf("%s: imports %s: a command crosses its face one way, and what parses and asks knows neither what draws nor what reaches out", file, inside))
			case strings.HasPrefix(from, "presentation/") && (strings.HasPrefix(to, "application/") || strings.HasPrefix(to, "infrastructure/")):
				v = append(v, fmt.Sprintf("%s: imports %s: a command crosses its face one way, and what draws knows neither what parses nor what reaches out", file, inside))
			case strings.HasPrefix(from, "infrastructure/") && strings.HasPrefix(to, "presentation/presenter/"):
				v = append(v, fmt.Sprintf("%s: imports %s: an adapter draws the generic UI and knows no presenter, so it knows no noun", file, inside))
			case strings.HasPrefix(from, "infrastructure/outbound/") && strings.HasPrefix(to, "infrastructure/inbound/"):
				v = append(v, fmt.Sprintf("%s: imports %s: what reaches out is never started by what comes in", file, inside))
			}
		}
	}
	return v
}

// value: what does input and output in the standard library, by import and by word.
var (
	channels = []string{"os", "os/exec", "io", "bufio", "net", "syscall", "log"}
	printing = regexp.MustCompile(`fmt\.(Print|Fprint|Scan|Fscan)`)
)

// invariant: what draws does no input and no output: the generic UI and every presenter answer a value, which an
// adapter writes, so that one document is said the same to a person, to a pipe and as data.
func (t Tree) mute() []string {
	var v []string
	for _, file := range t.files(t.face()+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if slices.Contains(channels, imported) {
				v = append(v, fmt.Sprintf("%s: imports %s: what draws answers a value, and does no input and no output", file, imported))
			}
		}
		raw, _ := fs.ReadFile(t.FS, file)
		if said := printing.Find(raw); said != nil {
			v = append(v, fmt.Sprintf("%s: says %s: what draws answers a value, and does no input and no output", file, said))
		}
	}
	return v
}

// invariant: `--json` is the data, never the drawing. The adapter that writes it is handed the document a call
// answered and imports nothing that draws; what draws is never serialised.
func (t Tree) data() []string {
	var v []string
	face := t.face()
	for _, file := range t.files(path.Join(face, dataAdapter), isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if inside, isLocal := local(imported); isLocal && strings.HasPrefix(inside+"/", face+"/presentation/") {
				v = append(v, fmt.Sprintf("%s: imports %s: `--json` is the document a call answered, written as it is, and never a drawing of it", file, inside))
			}
		}
	}
	for _, file := range t.files(face+"/presentation", isGo) {
		if t.proof(file) {
			continue
		}
		for _, imported := range t.imports(file) {
			if strings.HasPrefix(imported+"/", "encoding/") {
				v = append(v, fmt.Sprintf("%s: imports %s: a drawing is never serialised; `--json` is the data", file, imported))
			}
		}
	}
	return v
}

// value: a text written in code, between quotes of either kind; and a word of a sentence.
var (
	literal = regexp.MustCompile("\"(?:[^\"\\\\\n]|\\\\.)*\"|`[^`]*`")
	spoken  = regexp.MustCompile(`^[A-Za-z][A-Za-z'-]*[.,:;!?]?$`)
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

// invariant: no code of the command line forms a sentence. A sentence a person reads has one owner: the unit whose
// call declares the failure or the finding, or the one list of messages of the command line, where an entry holds
// the sentence word for word or says it is owed.
func (t Tree) sentences() []string {
	var v []string
	for _, file := range t.files(t.face(), isGo) {
		if t.proof(file) {
			continue
		}
		raw, _ := fs.ReadFile(t.FS, file)
		for _, line := range strings.Split(string(raw), "\n") {
			if strings.HasPrefix(strings.TrimSpace(line), "//") {
				continue
			}
			for _, text := range literal.FindAllString(line, -1) {
				if sentence(text) {
					v = append(v, fmt.Sprintf("%s: says %s: no code of the command line forms a sentence; it is a failure or a finding of the unit whose call declares it, or an entry of %s", file, text, messagesFile))
				}
			}
		}
	}
	file := path.Join(t.face(), messagesFile)
	for _, message := range t.sayings().Messages {
		switch says, owed := strings.TrimSpace(message.Says) != "", strings.TrimSpace(message.Owed) != ""; {
		case !says && !owed:
			v = append(v, fmt.Sprintf("%s: the message %s holds neither the sentence it says nor, under `owed`, what it must say", file, message.ID))
		case says && owed:
			v = append(v, fmt.Sprintf("%s: the message %s holds its sentence and says it is owed", file, message.ID))
		}
	}
	for _, word := range t.sayings().Words {
		if strings.TrimSpace(word.Says) == "" || strings.TrimSpace(word.Leads) == "" {
			v = append(v, fmt.Sprintf("%s: the word %s does not hold the word it draws and what it leads", file, word.ID))
		}
	}
	return v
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
