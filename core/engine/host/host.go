package host

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"spwn.sh/core/extension"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
)

var (
	Refused = failure.Mode{
		Code:   "extension.refused",
		Type:   failure.Failed,
		When:   "an extension of this build declares what the core cannot hold",
		Repair: "fix what the message names, in the `extension.go` of that extension",
	}
	NotGranted = failure.Mode{
		Code:   "extension.not-granted",
		Type:   failure.Failed,
		When:   "an extension reached for what its grants do not declare",
		Repair: "add the grant to its `extension.go`, or remove the reach",
	}
	NoMachine = failure.Mode{
		Code:   "extension.no-machine",
		Type:   failure.NotFound,
		When:   "this host has no machine of that name",
		Repair: "run `machines list` to read the names",
	}
	Unreachable = failure.Mode{
		Code:   "extension.machine-unreachable",
		Type:   failure.Failed,
		When:   "the machine could not be reached, so nothing was asked of it",
		Repair: "check that `machines list` shows it running, then run it again",
	}
	Released = failure.Mode{
		Code:   "extension.released",
		Type:   failure.Refused,
		When:   "the machine is still run by the released Spwn, so nothing acts on it before the swap",
		Repair: "do it from the released Spwn; --plan still says what it would do",
	}
)

// value: how the core opens the machine a call names, before the extension hears of it.
type Open func(ctx context.Context, machine string) (extension.Machine, error)

// value: the name This Mac has, as its first run gave it; found false when none was given.
type Here func(ctx context.Context) (name string, found bool, err error)

var (
	noun    = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)
	display = regexp.MustCompile(`^[a-z][a-z0-9]*$`)
)

// value: every grant the API knows.
var Grants = []extension.Grant{extension.RunOnMachine, extension.HostFiles, extension.RunAsRoot, extension.HomeFiles}

// invariant: the program is composed only of extensions the core can hold: every refusal is made here, once, before
// any call runs, and names the extension and the declaration at fault.
func Validate(extensions ...extension.Extension) error {
	owners := map[string]string{}
	places := map[string]string{}
	for _, e := range extensions {
		if wrong := refusal(e); wrong != "" {
			return Refused.Of(e.Name + ": " + wrong)
		}
		for _, claimed := range Nouns(e) {
			if other, taken := owners[claimed]; taken {
				return Refused.Of(fmt.Sprintf("%s: %s is already given by %s", e.Name, claimed, other))
			}
			owners[claimed] = e.Name
		}
		for _, shown := range Listed(e) {
			at := fmt.Sprintf("%s/%d", e.Space, shown.Order)
			if other, taken := places[at]; taken {
				return Refused.Of(fmt.Sprintf("%s: the page %s is placed at %d, as the page %s: two pages of one space never tie", e.Name, shown.ID, shown.Order, other))
			}
			places[at] = shown.ID + " of " + e.Name
		}
	}
	if wrong := coreActs(extensions); wrong != "" {
		return Refused.Of(wrong)
	}
	for _, e := range extensions {
		for _, key := range configured(e) {
			if other, taken := owners["the key "+key]; taken {
				return Refused.Of(fmt.Sprintf("%s: the configuration key %s has the name of the key %s given by %s: how the program runs is not what a machine should be", e.Name, key, key, other))
			}
		}
	}
	return nil
}

// invariant: a part of the core declares as an act a call named `<brick>.<verb>`, its own or another brick's of the
// core, never an extension's: an extension's call is offered by the extension's pages alone.
func coreActs(parts []extension.Extension) string {
	spaced := map[string]bool{}
	for _, e := range parts {
		if e.Space != "" {
			spaced[e.Name] = true
		}
	}
	for _, e := range parts {
		if e.Space != "" {
			continue
		}
		for _, shown := range e.Pages {
			for _, act := range shown.Acts {
				brick, verb, named := strings.Cut(act, ".")
				switch {
				case !named || !noun.MatchString(brick) || verb == "":
					return fmt.Sprintf("%s: the page %s offers the act %q, which is no call named <brick>.<verb>", e.Name, shown.ID, act)
				case spaced[brick]:
					return fmt.Sprintf("%s: the page %s offers the act %q, the call of the extension %s: a part of the core declares the calls of the core alone", e.Name, shown.ID, act, brick)
				}
			}
		}
	}
	return ""
}

// invariant: an act a part of the core declares is a call the program answers, its own or another brick's: a part
// alone does not know the bricks beside it, so this is held once every call of the program is composed.
func Unanswered(parts []extension.Extension, calls []call.Handler) string {
	for _, e := range parts {
		if e.Space != "" {
			continue
		}
		for _, shown := range e.Pages {
			for _, act := range shown.Acts {
				if !slices.ContainsFunc(calls, func(h call.Handler) bool { return h.Meta().Name == act }) {
					return fmt.Sprintf("%s: the page %s offers the act %q, which no brick of the program answers", e.Name, shown.ID, act)
				}
			}
		}
	}
	return ""
}

// value: the keys of the configuration an extension declares, or will.
func configured(e extension.Extension) []string {
	if e.Outline != nil {
		return e.Outline.Configuration
	}
	keys := make([]string, len(e.Configuration.Keys))
	for i, key := range e.Configuration.Keys {
		keys[i] = key.Name
	}
	return keys
}

// value: what is wrong with an outline: it gives names alone, each one a name its concept could carry.
func outlined(e extension.Extension) string {
	if len(e.Kinds)+len(e.Calls)+len(e.Keys)+len(e.Pages)+len(e.Checks)+len(e.Jobs)+len(e.Histories)+len(e.Configuration.Keys) > 0 {
		return "it is an outline and gives more than names: an outline holds nothing that runs"
	}
	for _, named := range e.Outline.Calls {
		if brick, verb, _ := strings.Cut(named, "."); brick != e.Name || !noun.MatchString(verb) {
			return fmt.Sprintf("the call %s is not named %s.<verb>", named, e.Name)
		}
	}
	o := e.Outline
	for _, named := range slices.Concat(o.Kinds, o.Keys, ids(o.Pages), o.Checks, o.Configuration) {
		if !noun.MatchString(named) {
			return fmt.Sprintf("the name %q is not lowercase letters, digits and dashes", named)
		}
	}
	return misplaced(o.Pages)
}

// value: the pages an extension gives or will give, each with the icon and the place the tree lists it under.
func Listed(e extension.Extension) []extension.Outlined {
	if e.Outline != nil {
		return e.Outline.Pages
	}
	listed := make([]extension.Outlined, len(e.Pages))
	for i, shown := range e.Pages {
		listed[i] = extension.Outlined{ID: shown.ID, Title: shown.Title, Icon: shown.Icon, Order: shown.Order}
	}
	return listed
}

func ids(pages []extension.Outlined) []string {
	named := make([]string, len(pages))
	for i, shown := range pages {
		named[i] = shown.ID
	}
	return named
}

// value: what is wrong with where a page is listed: no title, an icon a face does not draw, or no place in the tree.
func misplaced(pages []extension.Outlined) string {
	for _, shown := range pages {
		switch {
		case shown.Title == "":
			return fmt.Sprintf("the page %s says no title: the tree lists a page by its title", shown.ID)
		case !slices.Contains(extension.Icons, shown.Icon):
			return fmt.Sprintf("the page %s says the icon %q, which is none of %v", shown.ID, shown.Icon, extension.Icons)
		case shown.Order < 1:
			return fmt.Sprintf("the page %s says no place in the tree: its order counts from 1", shown.ID)
		}
	}
	return ""
}

// value: the section of the configuration an extension declares, named after it: the one name a section can have.
func Section(e extension.Extension) extension.Section {
	section := e.Configuration
	section.Name = e.Name
	return section
}

// value: every noun an extension gives the program, each said with its concept.
func Nouns(e extension.Extension) []string {
	nouns := []string{"the name " + e.Name}
	if o := e.Outline; o != nil {
		for concept, names := range map[string][]string{"the kind ": o.Kinds, "the key ": o.Keys, "the page ": ids(o.Pages)} {
			for _, named := range names {
				nouns = append(nouns, concept+named)
			}
		}
		slices.Sort(nouns[1:])
	}
	for _, kind := range e.Kinds {
		nouns = append(nouns, "the kind "+kind.Name)
	}
	for _, key := range e.Keys {
		nouns = append(nouns, "the key "+key.Name)
	}
	for _, shown := range e.Pages {
		nouns = append(nouns, "the page "+shown.ID)
	}
	return nouns
}

func refusal(e extension.Extension) string {
	summary := strings.TrimSuffix(e.Summary, ".")
	switch {
	case !noun.MatchString(e.Name):
		return "its name is not lowercase letters, digits and dashes"
	case summary == "" || summary == e.Summary || strings.Contains(summary, ". "):
		return "its summary is not one sentence"
	}
	for i, grant := range e.Grants {
		if !slices.Contains(Grants, grant) || slices.Contains(e.Grants[:i], grant) {
			return fmt.Sprintf("the grant %q is unknown, or declared twice", grant)
		}
	}
	for _, command := range e.Commands {
		if noun, verb, named := strings.Cut(command.Call, "."); !named || noun != e.Name || verb == "" {
			return fmt.Sprintf("the command %q is no call named %s.<verb>: an extension commands its own noun alone", command.Call, e.Name)
		}
	}
	if wrong := admin(e); wrong != "" {
		return wrong
	}
	if wrong := homeFolders(e); wrong != "" {
		return wrong
	}
	if e.Outline != nil && (e.Opens != nil || e.Ends != nil) {
		return "it is an outline and gives more than names: an outline holds nothing that runs"
	}
	if e.Outline != nil {
		return outlined(e)
	}
	runs := slices.Contains(e.Grants, extension.RunOnMachine)
	var calls []string
	for _, bound := range e.Calls {
		meta := bound(nil).Meta()
		calls = append(calls, meta.Name)
		if meta.Brick() != e.Name {
			return fmt.Sprintf("the call %s is not named %s.<verb>", meta.Name, e.Name)
		}
		if slices.ContainsFunc(meta.Inputs, func(in call.Input) bool { return in.Name == "machine" || in.On }) {
			return fmt.Sprintf("the call %s reads an input named machine, or the machine it acts on, which the core reads first", meta.Name)
		}
	}
	for _, kind := range e.Kinds {
		if !noun.MatchString(kind.Name) || kind.Accepts == nil {
			return fmt.Sprintf("the kind %q has no name or no schema", kind.Name)
		}
		if _, err := Entries(context.Background(), kind, nil); err != nil {
			return fmt.Sprintf("the kind %s ships an entry it does not accept: %v", kind.Name, err)
		}
	}
	for _, key := range e.Keys {
		switch {
		case !noun.MatchString(key.Name) || key.Plan == nil:
			return fmt.Sprintf("the key %q has no name or no plan", key.Name)
		case !slices.Contains([]extension.Phase{"", extension.PhaseImage, extension.PhaseBoot, extension.PhaseApply}, key.Phase):
			return fmt.Sprintf("the key %s is planned in %q, which is no part of a machine's life", key.Name, key.Phase)
		case !runs:
			return fmt.Sprintf("the key %s needs the grant %s: its steps run on the machine", key.Name, extension.RunOnMachine)
		}
	}
	for _, shown := range e.Pages {
		switch {
		case !noun.MatchString(shown.ID) || shown.Title == "":
			return fmt.Sprintf("the page %q has no id or no title", shown.ID)
		case len(shown.Pattern.Holds()) == 0:
			return fmt.Sprintf("the page %s is laid out in %q, which is none of the six patterns", shown.ID, shown.Pattern)
		case !slices.Contains(calls, shown.Answers):
			return fmt.Sprintf("the page %s is answered by %q, which is no call of the extension", shown.ID, shown.Answers)
		case shown.Blocks != nil && shown.Code != "":
			return fmt.Sprintf("the page %s is blocks and code together: its body has one author", shown.ID)
		case shown.Blocks == nil && shown.Code == "":
			return fmt.Sprintf("the page %s is neither blocks nor code: nothing draws its body", shown.ID)
		case shown.Every != nil && shown.Blocks == nil:
			return fmt.Sprintf("the page %s is read over every machine and is no page of blocks: only a presenter folds the rows", shown.ID)
		case shown.Code != "" && !display.MatchString(shown.Code):
			return fmt.Sprintf("the page %s is drawn by the code %q, which is no name of a file of `display/`", shown.ID, shown.Code)
		}
		for _, act := range shown.Acts {
			if e.Space != "" && !slices.Contains(calls, act) {
				return fmt.Sprintf("the page %s offers the act %q, which is no call of the extension", shown.ID, act)
			}
		}
	}
	if wrong := misplaced(Listed(e)); wrong != "" {
		return wrong
	}
	for _, check := range e.Checks {
		if !noun.MatchString(check.Name) || check.Read == nil {
			return fmt.Sprintf("the check %q has no name or no read", check.Name)
		}
	}
	for _, job := range e.Jobs {
		if !noun.MatchString(job.Name) || job.Run == nil {
			return fmt.Sprintf("the job %q has no name or nothing to run", job.Name)
		}
	}
	for i, history := range e.Histories {
		switch {
		case !noun.MatchString(history.Name) || history.Keeps < 1:
			return fmt.Sprintf("the history %q has no name, or keeps nothing", history.Name)
		case strings.TrimSpace(history.Description) == "" || strings.Contains(history.Description, "\n"):
			return fmt.Sprintf("the history %s has no description of one line", history.Name)
		case slices.ContainsFunc(e.Histories[:i], func(other extension.History) bool { return other.Name == history.Name }):
			return fmt.Sprintf("the history %s is declared twice", history.Name)
		}
	}
	if err := Section(e).Sound(); err != nil {
		return "its configuration: " + err.Error()
	}
	for _, key := range e.Configuration.Keys {
		if !noun.MatchString(key.Name) {
			return fmt.Sprintf("the configuration key %q is not lowercase letters, digits and dashes", key.Name)
		}
	}
	return ""
}

// invariant: the handle an extension is given reaches what its grants declare, and nothing else.
func Scoped(e extension.Extension, machine extension.Machine) extension.Machine {
	return scoped{Machine: machine, of: e}
}

type scoped struct {
	extension.Machine
	of extension.Extension
}

func (s scoped) Run(ctx context.Context, command ...string) (extension.Ran, error) {
	if !slices.Contains(s.of.Grants, extension.RunOnMachine) {
		return extension.Ran{}, NotGranted.Of(s.of.Name + ": " + string(extension.RunOnMachine))
	}
	return s.Machine.Run(ctx, command...)
}

func (s scoped) Home(ctx context.Context) (extension.Home, error) {
	if !slices.Contains(s.of.Grants, extension.HostFiles) {
		return nil, NotGranted.Of(s.of.Name + ": " + string(extension.HostFiles))
	}
	return s.Machine.Home(ctx)
}

// invariant: a plan is checked before the port is asked: an extension without the grant, or a plan it does not
// declare in `Admin`, is refused, and the owner is asked nothing.
func (s scoped) Root(ctx context.Context, plan string) (extension.Rooted, error) {
	if !slices.Contains(s.of.Grants, extension.RunAsRoot) {
		return nil, NotGranted.Of(s.of.Name + ": " + string(extension.RunAsRoot))
	}
	if _, declared := Plan(s.of, plan); !declared {
		return nil, NotGranted.Of(s.of.Name + ": the admin plan " + plan)
	}
	return s.Machine.Root(ctx, plan)
}

// invariant: a file of the home is reached only by an extension with the grant `home-files`, in a folder it names in
// `Home`, and by a name that is one plain name, never a path: anything else is refused before the door is asked.
func (s scoped) homed(folder, name string) error {
	switch {
	case !slices.Contains(s.of.Grants, extension.HomeFiles):
		return NotGranted.Of(s.of.Name + ": " + string(extension.HomeFiles))
	case !slices.Contains(s.of.Home, folder):
		return NotGranted.Of(s.of.Name + ": the folder of the home " + folder)
	case name == "" || name == "." || name == ".." || strings.ContainsAny(name, "/\\\x00"):
		return NotGranted.Of(s.of.Name + ": the name " + strconv.Quote(name) + ", which is no plain name")
	}
	return nil
}

func (s scoped) Read(ctx context.Context, folder, name string) ([]byte, error) {
	if err := s.homed(folder, name); err != nil {
		return nil, err
	}
	return s.Machine.Read(ctx, folder, name)
}

func (s scoped) Remove(ctx context.Context, folder, name string) error {
	if err := s.homed(folder, name); err != nil {
		return err
	}
	return s.Machine.Remove(ctx, folder, name)
}

func (s scoped) Installed(ctx context.Context, path string) (bool, error) {
	if !slices.Contains(s.of.Grants, extension.HomeFiles) {
		return false, NotGranted.Of(s.of.Name + ": " + string(extension.HomeFiles))
	}
	return s.Machine.Installed(ctx, path)
}

func (s scoped) Entries(ctx context.Context, kind string) ([]extension.Entry, error) {
	if !slices.ContainsFunc(s.of.Kinds, func(declared extension.Kind) bool { return declared.Name == kind }) {
		return nil, NotGranted.Of(s.of.Name + ": the kind " + kind)
	}
	return s.Machine.Entries(ctx, kind)
}

func (s scoped) Remember(ctx context.Context, history string, document json.RawMessage) error {
	if _, err := Keeps(s.of, history); err != nil {
		return err
	}
	return s.Machine.Remember(ctx, history, document)
}

func (s scoped) History(ctx context.Context, history string) ([]json.RawMessage, error) {
	if _, err := Keeps(s.of, history); err != nil {
		return nil, err
	}
	return s.Machine.History(ctx, history)
}

// value: how many documents a history keeps, as its extension declared it; one it did not declare is refused.
func Keeps(e extension.Extension, history string) (int, error) {
	for _, declared := range e.Histories {
		if declared.Name == history {
			return declared.Keeps, nil
		}
	}
	return 0, NotGranted.Of(e.Name + ": the history " + history)
}

// value: the calls of an extension as the program hears them: each reads the machine `--on` names first, This Mac
// when none is named, opens it, and hands the extension its scoped handle. A call is far when its declaration or its command says so, and local otherwise.
func Calls(e extension.Extension, open Open, here Here) []call.Handler {
	handlers := make([]call.Handler, len(e.Calls))
	for i, bound := range e.Calls {
		handlers[i] = onMachine{of: e, bound: bound, open: open, here: here}
	}
	return handlers
}

type onMachine struct {
	of    extension.Extension
	bound extension.Call
	open  Open
	here  Here
}

// value: whether the released Spwn still holds the machine a handle opens, as the engine hands what it holds there.
func held(released extension.Released) bool {
	return released.Tailnet || len(released.Labels) > 0
}

// invariant: the one refusal of an act on a machine the released Spwn holds, for a call of a part and a call of a
// brick alike: made before the handler runs, and never to a plan, which changes nothing.
func refused(ctx context.Context, name string, acts bool) error {
	if !acts || call.IsPlanning(ctx) {
		return nil
	}
	return Released.Of(name)
}

// invariant: a call of a brick that says it acts (`Acts`) is refused, as a call of a part is, on a machine the
// released Spwn holds: the one its input names under `machine`, and This Mac when it names none. Every other call
// passes as it is.
func Beside(holds func(ctx context.Context, machine string) bool, handlers ...call.Handler) []call.Handler {
	out := make([]call.Handler, len(handlers))
	for i, handler := range handlers {
		out[i] = handler
		if holds != nil && handler.Meta().Acts {
			out[i] = beside{Handler: handler, holds: holds}
		}
	}
	return out
}

type beside struct {
	call.Handler
	holds func(ctx context.Context, machine string) bool
}

func (b beside) Meta() call.Meta {
	meta := b.Handler.Meta()
	meta.Errors = append(slices.Clone(meta.Errors), Released)
	return meta
}

func (b beside) Invoke(ctx context.Context, raw json.RawMessage, each func(any)) (any, error) {
	meta := b.Meta()
	named := struct {
		Machine string `json:"machine"`
	}{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &named); err != nil {
			return nil, call.BadInput.Because(meta.Name, err)
		}
	}
	if err := refused(ctx, meta.Name, !call.IsPlanning(ctx) && b.holds(ctx, cmp.Or(named.Machine, extension.ThisMac))); err != nil {
		return nil, err
	}
	return b.Handler.Invoke(ctx, raw, each)
}

// invariant: a call acts when its declaration asks a word before it runs or says it acts, or its command says it
// plans, asks yes or no, or asks a name: every call that changes a machine is marked one of these ways, a call of a
// part of the core, which declares no command, by its declaration alone.
func (h onMachine) acts(meta call.Meta) bool {
	return meta.Confirms || meta.Plans || meta.Acts || slices.ContainsFunc(h.of.Commands, func(c extension.Command) bool {
		return c.Call == meta.Name && (c.Plans || c.Confirms || c.Names)
	})
}

func (h onMachine) Meta() call.Meta {
	meta := h.bound(nil).Meta()
	meta.Inputs = append([]call.Input{{Name: "machine", On: true, Help: "the machine it acts on; This Mac, or the one spwn use chose, when it is left out"}}, meta.Inputs...)
	meta.Errors = append(slices.Clone(meta.Errors), NoMachine, Unreachable, Released)
	meta.Far = meta.Far || slices.ContainsFunc(h.of.Commands, func(c extension.Command) bool { return c.Call == meta.Name && c.Far })
	if h.namesMachine(meta) {
		meta.Names = Machine
	}
	if names := meta.Here; names != nil {
		meta.Here = func(raw json.RawMessage) bool {
			fields := map[string]json.RawMessage{}
			if len(raw) > 0 && json.Unmarshal(raw, &fields) != nil {
				return true
			}
			delete(fields, Machine)
			rest, err := json.Marshal(fields)
			return err != nil || names(rest)
		}
	}
	return meta
}

// value: the input every call of an extension reads first, the machine it acts on. The core adds it, so whether the
// rest of the input names a path of the Mac that answers (`Here`) is read with it taken out, as the extension's own
// declaration reads its input.
const Machine = "machine"

// invariant: a call whose command asks a name typed and whose declaration names none, though it asks before it runs,
// asks the machine's: what it changes is the machine itself, and the name typed again is the one `--on` gives.
func (h onMachine) namesMachine(meta call.Meta) bool {
	return meta.Confirms && meta.Names == "" && meta.Word == "" && slices.ContainsFunc(h.of.Commands, func(c extension.Command) bool { return c.Call == meta.Name && c.Names })
}

func (h onMachine) Invoke(ctx context.Context, raw json.RawMessage, each func(any)) (any, error) {
	name := h.bound(nil).Meta().Name
	fields := map[string]json.RawMessage{}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &fields); err != nil {
			return nil, call.BadInput.Because(name, err)
		}
	}
	machine := extension.ThisMac
	switch given := call.Held(raw, Machine); {
	case len(given) > 1:
		return nil, call.BadInput.Of(name + ": the machine is named twice")
	case len(given) == 1 && string(given[0]) != "null":
		if err := json.Unmarshal(given[0], &machine); err != nil {
			return nil, call.BadInput.Because(name, err)
		}
	}
	for key := range fields {
		if strings.EqualFold(key, Machine) {
			delete(fields, key)
		}
	}
	rest, err := json.Marshal(fields)
	if err != nil {
		return nil, call.BadInput.Because(name, err)
	}
	if typed := confirmation.TypedOf(ctx); typed != "" && machine == extension.ThisMac {
		matched, err := h.named(ctx, typed)
		if err != nil {
			return nil, err
		}
		ctx = matched
	}
	meta := h.bound(nil).Meta()
	opened, err := h.open(ctx, machine)
	if err != nil {
		return nil, err
	}
	if err := refused(ctx, meta.Name, h.acts(meta) && held(opened.Released())); err != nil {
		return nil, err
	}
	out, err := h.bound(Scoped(h.of, opened)).Invoke(ctx, rest, each)
	if e := failure.From(err); err != nil && e.Mode.Code == confirmation.Needed.Code && h.namesMachine(h.bound(nil).Meta()) {
		return nil, confirmation.NameNeeded.Of(e.Subject)
	}
	return out, err
}

// invariant: a name typed again for a call on This Mac gives the word only when it is the name This Mac's first run
// gave it, or This Mac when it was given none; any other name is refused before the machine is opened.
func (h onMachine) named(ctx context.Context, typed string) (context.Context, error) {
	name, found := extension.ThisMac, false
	if h.here != nil {
		given, held, err := h.here(ctx)
		if err != nil {
			return nil, err
		}
		if held {
			name, found = given, true
		}
	}
	if typed != name && (found || typed != extension.ThisMac) {
		return nil, confirmation.Mismatch.Of(typed)
	}
	return confirmation.Named(ctx, typed), nil
}
