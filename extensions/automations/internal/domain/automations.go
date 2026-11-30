package domain

import (
	"errors"
	"slices"
	"strconv"
	"strings"
)

// value: the group a job is listed under: one that failed its last run, Spwn's own, or any other.
const (
	Failing = "failing"
	Spwn    = "spwn"
	Other   = "other"
)

// value: how a job runs now: a process it runs, or none while it waits.
const (
	Running = "running"
	Waiting = "waiting"
)

// value: one job as the job manager lists it, judged.
type Job struct {
	Label string
	Group string
	Run   string
	PID   int
	Exit  int
}

// value: the labels of Spwn's own jobs, by their opening: the one program and its app.
var own = []string{"sh.spwn.", "com.jterrazz.spwn."}

// invariant: a job is Spwn's own by its label alone, which only Spwn's own install writes.
func Own(label string) bool {
	return slices.ContainsFunc(own, func(prefix string) bool { return strings.HasPrefix(label, prefix) })
}

// invariant: the file of a job of the user is `Library/LaunchAgents/<label>.plist`, a path from the home: a label that
// would make it climb or leave that folder, a slash or a leading dot in it, names no file, and nothing is deleted.
func File(label string) (string, error) {
	if label == "" || strings.HasPrefix(label, ".") || strings.ContainsAny(label, "/\\\x00") {
		return "", errors.New("a label that names no file: " + strconv.Quote(label))
	}
	return "Library/LaunchAgents/" + label + ".plist", nil
}

// value: the line an administrator types to take a job of the whole system out, which Spwn never runs.
func SystemRemoval(label string) string {
	return "sudo launchctl bootout system/" + label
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
		jobs = append(jobs, judge(job))
	}
	return sorted(jobs), nil
}

// invariant: a job that waits after a last run that failed is failing, Spwn's own included; a running one is never.
func judge(job Job) Job {
	switch {
	case job.Run == Waiting && job.Exit != 0:
		job.Group = Failing
	case Own(job.Label):
		job.Group = Spwn
	default:
		job.Group = Other
	}
	return job
}

// value: the jobs failing first, then Spwn's own, then the rest, each group by label.
func sorted(jobs []Job) []Job {
	rank := map[string]int{Failing: 0, Spwn: 1, Other: 2}
	slices.SortStableFunc(jobs, func(a, b Job) int {
		if rank[a.Group] != rank[b.Group] {
			return rank[a.Group] - rank[b.Group]
		}
		return strings.Compare(a.Label, b.Label)
	})
	return jobs
}
