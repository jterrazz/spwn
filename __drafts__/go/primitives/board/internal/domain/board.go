package domain

import (
	"strconv"
	"strings"

	"spwn.sh/primitives/board/contract"
)

type Channel string

// invariant: a channel's name is safe as a file name on every system.
func NamedChannel(name string) (Channel, error) {
	if len(name) < 1 || len(name) > 63 || name[0] == '-' {
		return "", contract.BadChannel.Of(name)
	}
	for _, letter := range name {
		lowercase, digit := letter >= 'a' && letter <= 'z', letter >= '0' && letter <= '9'
		if !lowercase && !digit && letter != '-' {
			return "", contract.BadChannel.Of(name)
		}
	}
	return Channel(name), nil
}

func Text(raw string) (string, error) {
	text := strings.TrimSpace(raw)
	if text == "" {
		return "", contract.EmptyText.Of("")
	}
	return text, nil
}

// value: how many messages are read from the end of a channel when no count is said.
const lastLines = 50

// invariant: a count of messages is a whole number from 0, 0 for every message; none said is the last 50.
func Lines(raw string) (int, error) {
	if raw == "" {
		return lastLines, nil
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 {
		return 0, contract.BadLines.Of(raw)
	}
	return n, nil
}

// invariant: the last count messages, every one for 0, in their order.
func Last(messages []contract.Message, count int) []contract.Message {
	if count > 0 && len(messages) > count {
		return messages[len(messages)-count:]
	}
	return messages
}

// invariant: a message's number is its place in its channel, from 1.
func Numbered(texts []string) []contract.Message {
	messages := make([]contract.Message, len(texts))
	for i, text := range texts {
		messages[i] = contract.Message{Number: i + 1, Text: text}
	}
	return messages
}
