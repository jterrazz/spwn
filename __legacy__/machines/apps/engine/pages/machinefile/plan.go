package machinefile

import (
	"slices"
	"strconv"
	"strings"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
	"github.com/jterrazz/studio-station/apps/engine/machinefile"
	"github.com/jterrazz/studio-station/apps/engine/page"
	"github.com/jterrazz/studio-station/apps/engine/pages"
	"github.com/jterrazz/studio-station/apps/engine/settings"
)

// value: what a need asks of the owner, said once at the head of a plan.
// The password is asked by sudo itself; Touch ID is no word of station's
// until a setting turns it on.
func asks(n catalog.Need) string {
	switch n {
	case catalog.NeedSudo:
		return "asks your password once"
	case catalog.NeedTerminal:
		return "asks you on this terminal"
	case catalog.NeedLicense:
		return "asks you to accept a license"
	case catalog.NeedAppStoreLogin:
		return "needs the App Store signed in"
	}
	return string(n)
}

// value: what has to happen once a plan is applied, in the owner's words.
func restart(a catalog.AfterApply) string {
	switch a {
	case catalog.RestartDock:
		return "the Dock restarts"
	case catalog.RestartFinder:
		return "the Finder restarts"
	case catalog.RestartMenuBar:
		return "the menu bar restarts"
	case catalog.AfterLogout:
		return "log out and in again"
	case catalog.AfterReboot:
		return "restart the Mac"
	}
	return string(a)
}

func columns() []page.Column {
	return []page.Column{{Key: "name", Kind: page.KindText, Keep: 100}, {Key: "method", Kind: page.KindList, Keep: 40}}
}

// value: the values a step is given, as the plan shows them: `key value`,
// a `vault:` reference as itself, never what it names.
func values(s machinefile.Step) []string {
	keys := make([]string, 0, len(s.Values))
	for k := range s.Values {
		keys = append(keys, k)
	}
	slices.Sort(keys)
	out := make([]string, 0, len(keys))
	for _, k := range keys {
		out = append(out, k+" "+string(s.Values[k]))
	}
	return out
}

func lineRow(l machinefile.Line, words ...string) page.Row {
	row := page.Row{ID: l.Step.Package, Label: l.Step.Package, Mark: pages.MarkOf(l.Seen.State), Cells: []page.Value{page.Texts(l.Method())}}
	if l.Seen.Condition == machinefile.NotManaged {
		row.Mark = page.NotKnown
	}
	if l.Seen.State == "" {
		row.Mark = page.Absent
	}
	detail := l.Seen.Detail
	if slices.Contains(words, detail) || detail == string(l.Seen.Condition) {
		detail = ""
	}
	parts := slices.DeleteFunc(append(append(slices.Clone(words), values(l.Step)...), detail), func(s string) bool { return s == "" })
	if len(parts) > 0 {
		row.Detail = page.Texts(parts...)
	}
	return row
}

func section(id, title string, rows []page.Row) page.Section {
	items := make([]page.Item, 0, len(rows))
	for i := range rows {
		items = append(items, page.Item{Row: &rows[i]})
	}
	return page.Section{ID: id, Title: title, Columns: columns(), Items: items}
}

func why(l machinefile.Line) string {
	if l.Step.Why == "listed" {
		return ""
	}
	return l.Step.Why
}

// value: the version an install takes from the lock, as the plan says it;
// where the method cannot pin one, the version the lock records, said as
// recorded, never as taken.
func lockedWord(l machinefile.Line) string {
	switch {
	case l.Action != machinefile.Install:
		return ""
	case l.Step.Locked != "":
		return "locked " + l.Step.Locked
	case l.Step.Recorded != "":
		return "recorded " + l.Step.Recorded
	}
	return ""
}

func needsSection(p machinefile.Plan) []page.Section {
	if len(p.Needs) == 0 {
		return nil
	}
	rows := make([]page.Row, 0, len(p.Needs))
	for _, a := range p.Needs {
		rows = append(rows, page.Row{ID: string(a.Need), Label: strings.Join(a.Packages, ", "), Mark: page.Attention, Detail: page.Text(asks(a.Need))})
	}
	return []page.Section{section("needs", "Asks you", rows)}
}

func restartsSection(r []catalog.AfterApply) []page.Section {
	if len(r) == 0 {
		return nil
	}
	rows := make([]page.Row, 0, len(r))
	for _, a := range r {
		rows = append(rows, page.Row{ID: string(a), Label: restart(a)})
	}
	return []page.Section{section("after-apply", "Once applied", rows)}
}

// value: what `apply --remove` does with an extra, in the owner's words.
func fate(e machinefile.ExtraLine) string {
	switch e.Fate() {
	case machinefile.KeptRequired:
		return "required by " + strings.Join(e.RequiredBy, ", ") + ": kept"
	case machinefile.Taken:
		return "listed no longer"
	case machinefile.Gone:
		return "already gone"
	case machinefile.KeptIrreversible:
		return machinefile.CannotUninstall
	case machinefile.KeptHolding:
		return e.Holding() + ": kept"
	case machinefile.KeptManagerMissing:
		return "its manager " + e.Seen.Lacks + " is missing: kept"
	case machinefile.KeptAnotherWay, machinefile.KeptEdited:
		return machinefile.AnotherWay
	case machinefile.KeptUnread:
	}
	return "reads " + condition(e.Seen.Condition) + ": kept"
}

func extraRows(p machinefile.Plan, lead ...string) []page.Row {
	rows := make([]page.Row, 0, len(p.Extra))
	for _, e := range p.Extra {
		words := append(slices.Clone(lead), "installed by Machines for "+e.Installed.Machinefile+", "+fate(e))
		if e.Takes() {
			for _, n := range e.Step.Needs {
				if p.Asks(n) {
					words = append(words, asks(n))
				}
			}
		}
		rows = append(rows, page.Row{ID: e.Step.Package, Label: e.Step.Package, Mark: page.NotKnown, Cells: []page.Value{page.Texts(e.Step.Method)}, Detail: page.Texts(words...)})
	}
	return rows
}

func counted(n int, what string) string { return strconv.Itoa(n) + " " + what }

func lineCount(n int) string {
	if n == 1 {
		return "1 line"
	}
	return counted(n, "lines")
}

func head(label string, mark page.Mark, words []string) page.Section {
	row := page.Row{ID: "summary/head", Label: label, Mark: mark}
	if len(words) > 0 {
		row.Cells = []page.Value{page.Texts(words...)}
	}
	return page.Section{ID: "summary", Title: "Summary", Role: page.Summary, Fold: page.Open, Uncounted: true, Columns: []page.Column{{Key: "area", Kind: page.KindText, Keep: 100}, {Key: "value", Kind: page.KindList, Keep: 60}}, Items: []page.Item{{Row: &row}}}
}

func Plan(p machinefile.Plan, thisMac page.Context) page.Page {
	// invariant: a plan opens with what it asks of the owner, then what it
	// installs and sets, the apps adopted (there outside their method), what it leaves as it is, what is extra,
	// the owner's lines its phase runs, each shown before it runs, and what
	// has to happen once applied, each once; it ends on apply.
	// invariant: each file a line writes is a row under it, named before
	// the apply and never counted: the count is of packages and blocks.
	byAction := func(a machinefile.Action) (rows []page.Row, count int) {
		for _, l := range p.Of(a) {
			rows = append(rows, lineRow(l, why(l), lockedWord(l), undeclared(l)))
			rows = append(rows, fileRows(l)...)
			count++
		}
		blocks := blockRows(p, a)
		return append(rows, blocks...), count + len(blocks)
	}
	var words []string
	sections := needsSection(p)
	for _, part := range []struct {
		action      machinefile.Action
		id, title   string
		count, noun string
	}{
		{machinefile.Install, "install", "To install", "to install", ""},
		{machinefile.Set, "set", "To set", "to set", ""},
		{machinefile.Adopt, "adopt", "Adopted", "adopted", ""},
		{machinefile.Leave, "leave", "Left as it is", "left as it is", ""},
	} {
		if rows, count := byAction(part.action); len(rows) > 0 {
			sections = append(sections, section(part.id, part.title, rows))
			words = append(words, counted(count, part.count))
		}
	}
	if kept := len(p.Of(machinefile.Keep)); kept > 0 {
		words = append(words, counted(kept, "present"))
	}
	if rows := append(extraRows(p), extraBlockRows(p)...); len(rows) > 0 {
		sections = append(sections, section("extra", "Extra", rows))
		words = append(words, counted(len(rows), "extra"))
	}
	if len(p.Left) > 0 {
		rows := make([]page.Row, 0, len(p.Left))
		for _, l := range p.Left {
			rows = append(rows, page.Row{ID: l.Package, Label: l.Package, Mark: page.Attention, Detail: page.Text(l.Detail)})
		}
		sections = append(sections, section("left", "Left by Machines", rows))
		words = append(words, counted(len(rows), "left by Machines"))
	}
	if rows := scriptRows(p); len(rows) > 0 {
		sections = append(sections, section("run", "To run", rows))
		words = append(words, lineCount(len(rows))+" to run")
	}
	if rows := accountRows(p); len(rows) > 0 {
		sections = append(sections, section("accounts", "Accounts", rows))
	}
	sections = append(sections, restartsSection(p.Restarts)...)
	sections = append(sections, skillSection(p)...)
	mark := page.OK
	var hints []page.Hint
	switch {
	case !p.Calm():
		mark = page.Absent
		removes := p.RemovesBlocks() || slices.ContainsFunc(p.Extra, machinefile.ExtraLine.Removes)
		if p.WritesBlocks() || len(p.PhaseScripts()) > 0 || slices.ContainsFunc(p.Lines, machinefile.Line.Acts) {
			hints = append(hints, page.Hint{Command: "station machinefile apply", Text: "carries it out"})
		}
		switch {
		case removes:
			hints = append(hints, page.Hint{Command: "station machinefile apply --remove", Text: "also removes what is extra"})
		case slices.ContainsFunc(p.Extra, machinefile.ExtraLine.Forgets), slices.ContainsFunc(p.Blocks, machinefile.Block.Forgets):
			hints = append(hints, page.Hint{Command: "station machinefile apply --remove", Text: "lets go of what is yours now"})
		}
	case len(words) == 0:
		words = []string{"nothing to do"}
	}
	sections = append([]page.Section{head(p.Name, mark, words)}, sections...)
	return page.Seal(page.Page{ID: ID, Command: "machinefile plan", Context: thisMac, Sections: sections, Hints: hints})
}

// value: the owner's lines the plan's phase runs, one row a line in the
// order they run, each with the Machinefile that says it.
func scriptRows(p machinefile.Plan) []page.Row {
	var rows []page.Row
	for _, s := range p.PhaseScripts() {
		for _, l := range machinefile.ScriptLines(s.Lines) {
			rows = append(rows, page.Row{ID: "run." + string(s.Phase) + "." + strconv.Itoa(len(rows)+1), Label: l, Mark: page.Absent, Cells: []page.Value{page.Texts("run." + string(s.Phase))}, Detail: page.Texts(s.Origin.Name)})
		}
	}
	return rows
}

// value: the accounts the chain gives, one row per key and file, its
// programs and who gives them, or who cleared the key; no verdict, since
// a VM's Mac grants them as it makes it.
func accountRows(p machinefile.Plan) []page.Row {
	rows := make([]page.Row, 0, len(p.Accounts))
	for _, a := range p.Accounts {
		key := "accounts." + a.Key
		said := map[string]string{"signins": "signed in by ", "grants": "granted by "}[a.Key]
		id, label := key+"/"+a.By.Name, strings.Join(a.Programs, ", ")
		if a.Cleared {
			id, said, label = id+"/cleared", "cleared by ", "none"
		}
		rows = append(rows, page.Row{ID: id, Label: label, Cells: []page.Value{page.Texts(key)}, Detail: page.Texts(said + a.By.Name)})
	}
	return rows
}

// value: the steps a phase's lines are once their turn came, in a run's
// page, one a file, named by its file; one not run says so.
func ranSteps(ran []machinefile.Ran) []pages.RunStep {
	out := make([]pages.RunStep, 0, len(ran))
	for _, r := range ran {
		why := []string{lineCount(len(machinefile.ScriptLines(r.Script.Lines)))}
		if r.State == catalog.StateAbsent {
			why = append(why, "not run")
		}
		out = append(out, pages.RunStep{ID: "run." + string(r.Script.Phase) + "/" + r.Script.Origin.Name, Label: "run." + string(r.Script.Phase), State: r.State, Cells: []page.Value{page.Version(""), page.Texts(r.Script.Origin.Name)}, Why: why, Detail: r.Detail})
	}
	return out
}

// invariant: the `spwn` skill is a step of a run's page only when it was
// not written, and never counted: a run's head and exit are its packages'.
func skillStep(failed string, left []string) []pages.RunStep {
	// invariant: one step for the skill at most: failed when a copy could
	// not be written (with every `spwn` folder left as a link said after
	// why), else ok naming the folders left as a link, else none.
	cells := []page.Value{page.Version(""), page.Texts("skill")}
	leftAs := "left as a link: " + strings.Join(left, ", ")
	switch {
	case failed != "" && len(left) > 0:
		return []pages.RunStep{{ID: "skill/spwn", Label: "spwn", State: catalog.StateBroken, Cells: cells, Detail: "not written: " + failed + "; " + leftAs}}
	case failed != "":
		return []pages.RunStep{{ID: "skill/spwn", Label: "spwn", State: catalog.StateBroken, Cells: cells, Detail: "not written: " + failed}}
	case len(left) > 0:
		return []pages.RunStep{{ID: "skill/spwn", Label: "spwn", State: catalog.StateOK, Cells: cells, Detail: leftAs}}
	}
	return nil
}

// value: a condition in the owner's words.
func condition(c machinefile.Condition) string { return strings.ReplaceAll(string(c), "-", " ") }

func Drift(d machinefile.Drift, thisMac page.Context) page.Page {
	// invariant: drift is the plan as conditions, one row per package in the
	// plan's order, then what is extra; its count is the drift's own, and
	// whatever is not counted reads present.
	p := d.Plan
	rows := make([]page.Row, 0, len(p.Lines)+len(p.Extra))
	for _, l := range p.Lines {
		word := condition(l.Seen.Condition)
		if l.Adopted() {
			word = "adopted"
		}
		// invariant: a setting left as it is (Off here, a value of the
		// owner's kept) is never said absent: what Machines wrote of it may
		// be there, so the row says it is left, then why.
		if l.Step.Kind == catalog.KindSetting && l.Seen.Condition == machinefile.Absent && l.Seen.State == catalog.StateDegraded {
			word = "left as it is"
		}
		rows = append(rows, lineRow(l, word))
	}
	for _, b := range p.Blocks {
		if b.Condition != machinefile.Extra {
			rows = append(rows, blockRow(b, condition(b.Condition), blockWhere(b)))
		}
	}
	rows = append(rows, extraRows(p, condition(machinefile.Extra))...)
	rows = append(rows, extraBlockRows(p, condition(machinefile.Extra))...)
	for _, l := range p.Left {
		rows = append(rows, page.Row{ID: "left/" + l.Package, Label: l.Package, Mark: page.Attention, Cells: []page.Value{page.Texts("setting")}, Detail: page.Texts("left by Machines", l.Detail)})
	}
	access := accessRows(d)
	mark, words := page.OK, []string{"no drift"}
	var hints []page.Hint
	if d.Differences > 0 {
		mark, words = page.Attention, []string{counted(d.Differences, "drifted"), counted(len(rows)+len(access)-d.Differences, "present")}
		hints = []page.Hint{{Command: "station machinefile plan", Text: "what apply would do"}}
	}
	sections := []page.Section{head(p.Name, mark, words), section("packages", "Packages", rows)}
	if len(access) > 0 {
		sections = append(sections, section("access", "Ports and accounts", access))
	}
	return page.Seal(page.Page{ID: ID, Command: "machinefile drift", Context: thisMac, Sections: sections, Hints: hints})
}

// value: each port and account of a VM held otherwise than its file
// gives it, in the owner's words.
func accessRows(d machinefile.Drift) []page.Row {
	var rows []page.Row
	for _, c := range d.Chapters {
		for _, f := range c.Differing {
			switch c.Chapter {
			case machinefile.ChapterPorts:
				rows = append(rows, accessRow("ports/"+strconv.Itoa(f.Port), "port "+strconv.Itoa(f.Port), f, held(string(f.SeenTo), "shared "+string(f.SeenTo), "not shared"), held(string(f.AskedTo), "its file opens it to "+string(f.AskedTo), "its file does not open it")))
			case machinefile.ChapterAccounts:
				seen, asked := "not signed in", "its file asks for it"
				if f.Condition == machinefile.Extra {
					seen, asked = "granted", "its file does not grant it"
				}
				rows = append(rows, accessRow("accounts/"+f.Account, f.Account, f, seen, asked))
			case machinefile.ChapterApps, machinefile.ChapterSettings:
			}
		}
	}
	return rows
}

func held(v, is, isNot string) string {
	if v == "" {
		return isNot
	}
	return is
}

func accessRow(id, label string, f machinefile.Differing, seen, asked string) page.Row {
	mark := page.Attention
	switch f.Condition {
	case machinefile.Absent:
		mark = page.Absent
	case machinefile.Extra:
		mark = page.NotKnown
	case machinefile.Present, machinefile.Outdated, machinefile.Changed, machinefile.NotManaged, machinefile.Unknown:
	}
	return page.Row{ID: id, Label: label, Mark: mark, Cells: []page.Value{page.Texts("")}, Detail: page.Texts(condition(f.Condition), seen+", "+asked)}
}

// value: a line's words in a run once it ended, filled by the surface for
// the reasons whose words are its own.

type Worded struct {
	machinefile.Done
	Words []string
}

func Applied(a machinefile.Applied, done, removed []Worded, thisMac page.Context) page.Page {
	// invariant: apply reads as every run does (pages.RunPage): the line
	// that sums it up, each package with its mark, its method and why it ran,
	// then each extra removed, the owner's lines of its phase, what has to
	// happen once applied, each once, and what to do next.
	steps := make([]pages.RunStep, 0, len(done)+len(removed))
	changed, failed, interrupted := 0, 0, a.Interrupted
	left := 0
	step := func(d Worded) {
		detail := d.Detail
		var said []string
		if w := why(d.Line); w != "" {
			said = append(said, w)
		}
		if d.Line.Action == machinefile.Adopt {
			said = append(said, "adopted")
		}
		if d.Line.Action == machinefile.Remove && d.State == catalog.StateOK {
			said = append(said, "removed")
		}
		said = append(said, values(d.Line.Step)...)
		if len(d.Words) > 0 {
			said, detail = append(said, d.Words[:len(d.Words)-1]...), d.Words[len(d.Words)-1]
		}
		steps = append(steps, pages.RunStep{ID: d.Line.Step.Package, State: d.State, Cells: []page.Value{page.Version(d.Version), page.Texts(d.Line.Method())}, Why: said, Detail: detail, Log: d.Log})
		if d.State == catalog.StateDegraded && d.Line.Step.Kind == catalog.KindSetting && (d.Line.Action == machinefile.Leave || strings.HasPrefix(d.Detail, settings.StepLeft+": ")) {
			left++
		}
		switch {
		case d.Reason == machinefile.Interrupted:
			interrupted = true
		case d.State == catalog.StateBroken:
			failed++
		case d.Installed || (d.Line.Acts() && d.State == catalog.StateOK) || (d.Line.Action == machinefile.Remove && d.State == catalog.StateOK):
			changed++
		}
	}
	for _, d := range done {
		step(d)
	}
	block := func(b machinefile.BlockDone) {
		steps = append(steps, pages.RunStep{ID: b.ID, Label: b.Package, State: b.State, Cells: []page.Value{page.Version(""), page.Texts(blockMethod)}, Detail: strings.TrimSuffix(blockWhere(b.Block)+": "+b.Detail, ": ")})
		switch {
		case b.State == catalog.StateBroken:
			failed++
		case b.Action == machinefile.Set && b.State == catalog.StateOK && b.Detail == "written":
			changed++
		case b.Action == machinefile.Remove && b.State == catalog.StateOK && b.Detail == "removed":
			changed++
		}
	}
	for _, b := range a.Blocks {
		if b.Condition != machinefile.Extra {
			block(b)
		}
	}
	for _, d := range removed {
		step(d)
	}
	for _, b := range a.Blocks {
		if b.Condition == machinefile.Extra {
			block(b)
		}
	}
	for _, s := range ranSteps(a.Ran) {
		steps = append(steps, s)
		switch s.State {
		case catalog.StateBroken:
			failed++
		case catalog.StateOK:
			changed++
		default:
		}
	}
	r := pages.Run{Command: "machinefile apply", Columns: []page.Column{{Key: "name", Kind: page.KindText, Keep: 100}, {Key: "version", Kind: page.KindVersion, Keep: 50}, {Key: "method", Kind: page.KindList, Keep: 30}}, Steps: steps, Empty: "packages in " + a.Plan.Name, Extra: restartsSection(a.Plan.Restarts)}
	var words []string
	switch {
	case interrupted:
		r.Head = &pages.RunHead{Label: a.Plan.Name + " interrupted", Mark: page.Broken}
		r.Next = []page.Hint{{Command: "station machinefile apply", Text: "resumes"}}
	case failed > 0:
		r.Head = &pages.RunHead{Label: counted(failed, "of "+strconv.Itoa(len(steps))+" failed applying "+a.Plan.Name), Mark: page.Broken}
		r.Next = []page.Hint{{Command: "station machinefile apply", Text: "tries what failed again"}}
	default:
		r.Head = &pages.RunHead{Label: "Applied " + a.Plan.Name, Mark: page.OK}
	}
	if changed > 0 {
		words = append(words, counted(changed, "changed"))
	}
	// invariant: a run that left a setting as it is (a value of the
	// owner's kept, a file of his not replaced) says so on its summary and
	// ends on one line of its own: its rows alone never read as a whole
	// success.
	if left > 0 {
		words = append(words, pages.LeftCount(left))
		r.Steps = append(r.Steps, pages.RunStep{ID: "left", Label: pages.LeftCount(left), State: catalog.StateDegraded})
	}
	if a.Bound != "" {
		words = append(words, "this machine carries "+a.Bound)
	}
	r.Head.Words = words
	r.Steps = append(r.Steps, skillStep(a.SkillFailed, a.SkillLeft)...)
	return pages.RunPage(r, thisMac)
}
