package gateway

// value: a refusal as the command line tells it, whoever gave it: its code, which a program matches; its type; what it
// is about; its sentence and its repair, word for word as their owner wrote them; what caused it, a refusal itself or
// words; and the status the command exits with.
type Refusal struct {
	Code    string
	Type    string
	Subject string
	When    string
	Repair  string
	Because *Refusal
	Cause   string
	Exit    int
}

// value: one sentence the command line says by itself, from its list of messages: its id, its words, its status.
type Message struct {
	ID   string
	Says string
	Exit int
}

// value: where a command writes, for the reader it has: drawn for a person or a pipe, or written as data.
type Output interface {
	Answer(Answer)
	Refuse(Refusal)
}
