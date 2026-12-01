package domain

import (
	"bytes"
	"encoding/xml"
	"errors"
	"slices"
	"strconv"
	"strings"
)

// value: the group a job is listed under: one that failed its last run, one whose program is gone, Spwn's own, one of
// an app Spwn knows, or one it does not.
const (
	Failing = "failing"
	Orphan  = "orphan"
	Spwn    = "spwn"
	Known   = "known"
	Unknown = "unknown"
)

// value: the groups in the order they are listed.
var Groups = []string{Failing, Orphan, Spwn, Known, Unknown}

// value: the groups a list says whole without `--all`: the ones that need the owner.
var Unfolded = []string{Failing, Orphan}

// value: how a job runs now: a process it runs, or none while it waits.
const (
	Running = "running"
	Waiting = "waiting"
)

// value: the folder of the home the jobs of the machine's user are files of, and the one their removal reaches.
const Folder = "Library/LaunchAgents"

// value: one job as the job manager lists it, judged: the app it belongs to when Spwn knows it.
type Job struct {
	Label string
	Group string
	App   string
	Run   string
	PID   int
	Exit  int
}

// value: the labels of Spwn Next's own jobs, by their opening: the one program and its app's id, which opens inside
// the bundle the released Spwn claims, so it is checked before the released Spwn's; theirs are the engine's to hand,
// through the machine, and never written here.
var own = []string{"sh.spwn.", "com.jterrazz.spwn.next"}

// invariant: a job is Spwn's own by its label alone, which only Spwn's own install writes.
func Own(label string) bool {
	return slices.ContainsFunc(own, func(prefix string) bool { return strings.HasPrefix(label, prefix) })
}

// value: an app whose jobs Spwn knows, by the opening of their labels, as the owner's Macs were seen to carry them
// (2026-11-03, the launch owners Machines knew).
type app struct {
	prefix string
	name   string
}

var apps = []app{
	{"com.github.facebook.watchman", "watchman"},
	{"com.canonical.multipass", "multipass"},
	{"TC3Q7MAJXF.com.adguard.safari.", "AdGuard"},
	{"com.adguard.", "AdGuard"},
	{"notion.id.", "Notion"},
	{"dev.orbstack.", "OrbStack"},
	{"com.docker.", "Docker"},
	{"com.bjango.istatmenus", "iStat Menus"},
	{"com.anthropic.claudefordesktop", "Claude"},
	{"com.discord.", "Discord"},
	{"io.tailscale.", "Tailscale"},
	{"com.google.keystone", "Google Updater"},
	{"com.microsoft.", "Microsoft"},
}

// value: the app a job belongs to, by its label, when Spwn knows it.
func App(label string) (string, bool) {
	for _, known := range apps {
		if strings.HasPrefix(label, known.prefix) {
			return known.name, true
		}
	}
	return "", false
}

// invariant: the file of a job of the user is `<label>.plist`, right in the user's `Library/LaunchAgents`: a label
// that would make it climb or leave that folder, a slash or a leading dot in it, names no file, and nothing is read
// or deleted.
func File(label string) (string, error) {
	if label == "" || strings.HasPrefix(label, ".") || strings.ContainsAny(label, "/\\\x00") {
		return "", errors.New("a label that names no file: " + strconv.Quote(label))
	}
	return label + ".plist", nil
}

// invariant: the program a job's file runs is its `Program`, else the first of its `ProgramArguments`, read from the
// XML a property list is written in; a file in another form, or one that names no program, says none.
func Program(plist []byte) string {
	decoder := xml.NewDecoder(bytes.NewReader(plist))
	var key, text, program, first string
	for {
		token, err := decoder.Token()
		if err != nil {
			break
		}
		switch element := token.(type) {
		case xml.StartElement:
			text = ""
		case xml.CharData:
			text += string(element)
		case xml.EndElement:
			switch {
			case element.Name.Local == "key":
				key = strings.TrimSpace(text)
			case element.Name.Local == "string" && key == "Program":
				program, key = strings.TrimSpace(text), ""
			case element.Name.Local == "string" && key == "ProgramArguments":
				first, key = strings.TrimSpace(text), ""
			}
		}
	}
	if program != "" {
		return program
	}
	return first
}

// invariant: `launchctl list` is a line of titles, then one line a job: its process or a dash, the status its last run
// exited with, its label, separated by tabs. Anything else is no list of a job manager, and nothing of it is read.
func Read(listed string) ([]Job, error) {
	lines := strings.Split(strings.TrimRight(listed, "\n"), "\n")
	if len(lines) == 0 || lines[0] != "PID\tStatus\tLabel" {
		return nil, errors.New("no line of titles")
	}
	jobs := make([]Job, 0, len(lines)-1)
	for _, line := range lines[1:] {
		fields := strings.Split(line, "\t")
		if len(fields) != 3 || fields[2] == "" {
			return nil, errors.New("a line that is no job: " + strconv.Quote(line))
		}
		job := Job{Label: fields[2], Run: Waiting}
		if fields[0] != "-" {
			pid, err := strconv.Atoi(fields[0])
			if err != nil || pid < 1 {
				return nil, errors.New("a process that is no number: " + strconv.Quote(line))
			}
			job.PID, job.Run = pid, Running
		}
		exit, err := strconv.Atoi(fields[1])
		if err != nil {
			return nil, errors.New("a status that is no number: " + strconv.Quote(line))
		}
		job.Exit = exit
		jobs = append(jobs, job)
	}
	return jobs, nil
}

// invariant: a job of the released Spwn is Spwn's, failing or not, since nothing here acts on it. Then a job that
// waits after a last run that failed is failing, Spwn Next's own included; a running one is never. Then Spwn's own is
// Spwn's; then a job whose program is gone is an orphan; then one of an app Spwn knows is known, with its app; the
// rest is unknown.
func Judge(job Job, gone, released bool) Job {
	name, known := App(job.Label)
	switch {
	case released:
		job.Group = Spwn
	case job.Run == Waiting && job.Exit != 0:
		job.Group = Failing
	case Own(job.Label):
		job.Group = Spwn
	case gone:
		job.Group = Orphan
	case known:
		job.Group = Known
	default:
		job.Group = Unknown
	}
	if known {
		job.App = name
	}
	return job
}

// value: the jobs by group, in the order the groups are listed, each group by label.
func Sorted(jobs []Job) []Job {
	slices.SortStableFunc(jobs, func(a, b Job) int {
		if rank := slices.Index(Groups, a.Group) - slices.Index(Groups, b.Group); rank != 0 {
			return rank
		}
		return strings.Compare(a.Label, b.Label)
	})
	return jobs
}
