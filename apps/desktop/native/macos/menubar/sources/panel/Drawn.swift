import Foundation

// value: the word the engine gives a need read on this Mac (`packages/core/extension/extension.go`, `ThisMac`).
let thisMac = "This Mac"

// value: the two tones a need has, and never another word (`packages/core/engine/findings/contract/findings.go`).
let tones = ["bad": "exclamationmark.octagon", "warn": "exclamationmark.triangle"]

// value: the status item: the form of its mark, whether it is dimmed, and the words a reader of the screen hears. It
// value: holds no count: the item never says a number.
public struct Item: Equatable {
    public let form: Glyph.Form
    public let dimmed: Bool
    public let label: String
    // value: whether the app is another channel's than the first, `Spwn`: its mark is drawn as an outline.
    public internal(set) var next = false

    init(form: Glyph.Form, dimmed: Bool = false, label: String) {
        self.form = form
        self.dimmed = dimmed
        self.label = label
    }
}

// value: what the panel says of the engine at its top: one line, and the words under it.
public struct Header: Equatable {
    public let line: String
    public let under: String?
}

// value: what the owner may do with one need from the panel: fix it by its id, or clear it.
public enum Act: String, Equatable {
    case fix
    case clear
}

// value: one need as the panel draws it: the tone's symbol, what it says, where it was read, its repair in words, and
// value: what may be done with it. Its call is never drawn: a fix is asked of the engine by the need's id alone.
public struct Row: Equatable {
    public let id: String
    public let symbol: String
    public let says: String
    public let place: String
    public let repair: String
    public let unread: Bool
    public let acts: [Act]
}

// value: one machine of the list: its needs in words, and the lines its pages say once it is unfolded. With more than one
// value: Mac each machine is `under` its own; one of another Mac is read there, so it is `far` and never unfolds here.
public struct Machine: Equatable {
    public let mac: String
    public let name: String
    public let needs: String
    public let unfolded: Bool
    public let lines: [String]
    public let under: Bool
    public let far: Bool

    // invariant: two Macs may each hold a machine of one name.
    var id: String { "\(mac)/\(name)" }
}

// value: everything the panel draws, from what the engine answered alone: it ranks, colours and judges nothing.
public struct Drawn: Equatable {
    public let item: Item
    public let header: Header
    public let notice: String?
    public let rows: [Row]
    public let machines: [Machine]
    public let footer: [String]

    // invariant: the panel draws the answers it holds and nothing else: the engine ranks the needs, says their tone and
    // invariant: carries their fix; the panel keeps their order, draws a tone it does not know as a foreign answer, and
    // invariant: offers a fix only for a need read on this Mac that carries one, so a need of another Mac is never acted
    // invariant: on from here. The item is slashed only when no engine is there to answer (absent, or another Spwn's);
    // invariant: an engine that stopped answering or broke on the call may still be alive, so the item keeps its `last`
    // invariant: lit mark, dimmed (the panel's states).
    public static func of(
        name: String,
        heard: [String: Heard],
        unfolded: [String],
        last: Glyph.Form = .plain,
        zone: TimeZone = .current,
        seen: Seen = Seen()
    ) -> Drawn {
        let status = read(heard[Call.status], Status.shape, as: Status.self)
        var needs = read(heard[Call.needs], Needs.shape, as: Needs.self)
        if case let .read(document) = needs, let foreign = document.needs.first(where: { tones[$0.tone] == nil }) {
            needs = .foreign("its need \(foreign.id) has the tone \(foreign.tone), which this panel does not draw")
        }
        var mark = item(name: name, status: status, needs: needs, last: last, reading: seen.flying[Call.needs] != nil)
        mark.next = name != "Spwn"
        return Drawn(
            item: mark,
            header: header(status, name: name, zone: zone),
            notice: notice(status, needs, seen: seen),
            rows: rows(needs),
            machines: machines(needs, heard: heard, unfolded: unfolded, seen: seen),
            footer: ["Open \(name)", "Quit \(name)"]
        )
    }

    static func item(name: String, status: Read<Status>, needs: Read<Needs>, last: Glyph.Form, reading: Bool) -> Item {
        switch status {
        case .waiting:
            return Item(form: .plain, label: "\(name): reading its engine")
        case .absent:
            return Item(form: .slashed, label: "\(name): no engine answers")
        case .foreign:
            return Item(form: .slashed, label: "\(name): its engine answers in a form this panel does not read")
        case let .failed(said):
            return Item(form: last, dimmed: true, label: "\(name): \(said.when)")
        case .lost:
            return Item(form: last, dimmed: true, label: "\(name): its engine stopped answering")
        case .read:
            break
        }
        guard case let .read(document) = needs else {
            return Item(form: .plain, label: reading ? "\(name): reading what needs you" : "\(name): what needs you is not read")
        }
        return document.needs.isEmpty
            ? Item(form: .plain, label: "\(name): nothing needs you")
            : Item(form: .need, label: "\(name): something needs you")
    }

    // invariant: the panel says the name of the app it is the panel of, its channel's, so two apps of two channels open
    // invariant: on one Mac are told apart by their words, and the one quit is the one named.
    static func header(_ status: Read<Status>, name: String, zone: TimeZone) -> Header {
        switch status {
        case .waiting:
            return Header(line: "Reading \(name)'s engine", under: nil)
        case let .read(document) where document.open:
            return Header(line: "\(name) is open", under: "since \(time(document.since, zone: zone))")
        case .read:
            return Header(line: "\(name)'s engine says it is not open", under: nil)
        case .absent:
            return Header(line: "No engine answers on this Mac", under: "\(name)'s engine is not open")
        case let .failed(said):
            return Header(line: said.when, under: said.repair.isEmpty ? nil : said.repair)
        case let .lost(why):
            return Header(line: "\(name)'s engine stopped answering", under: why)
        case let .foreign(why):
            return Header(line: "\(name)'s engine answers in a form this panel does not read", under: why)
        }
    }

    // invariant: while what needs the owner is read again, the panel says it is reading and how old its last answer is,
    // invariant: or how long ago it asked when the engine never answered it, and keeps drawing that last answer: a read
    // invariant: in flight is never said lost or failed, whatever the read before it became.
    static func notice(_ status: Read<Status>, _ needs: Read<Needs>, seen: Seen) -> String? {
        guard case .read = status else { return nil }
        if let asked = seen.flying[Call.needs] {
            return seen.answered[Call.needs].map { "Reading what needs you…: its last answer is \(age(seen.at, $0)) old" }
                ?? "Reading what needs you…: asked \(age(seen.at, asked)) ago"
        }
        switch needs {
        case .waiting:
            return "Reading what needs you"
        case .read:
            return nil
        case let .failed(said):
            return said.repair.isEmpty ? said.when : "\(said.when): \(said.repair)"
        case .absent, .lost:
            return "What needs you could not be read"
        case let .foreign(why):
            return "What needs you is in a form this panel does not read: \(why)"
        }
    }

    static func rows(_ needs: Read<Needs>) -> [Row] {
        guard case let .read(document) = needs else { return [] }
        return document.needs.map { need in
            let local = need.from == thisMac
            return Row(
                id: need.id,
                symbol: tones[need.tone] ?? "",
                says: need.says,
                place: need.machine == need.from ? need.machine : "\(need.machine) · \(need.from)",
                repair: need.repair,
                unread: need.unread,
                acts: (local && need.fix != nil ? [.fix] : []) + [.clear]
            )
        }
    }

    // invariant: the engine counts the machines of this Mac alone; another Mac is known by the needs it reported, so it
    // invariant: is listed with the machines those name and never said to need nothing.
    static func machines(_ needs: Read<Needs>, heard: [String: Heard], unfolded: [String], seen: Seen) -> [Machine] {
        guard case let .read(document) = needs else { return [] }
        let others = firsts(document.needs.map(\.from)).filter { $0 != thisMac }
        let here = document.counts.map { count in
            let open = unfolded.contains(count.machine)
            let key = Call.key(Call.overview, machine: count.machine)
            return Machine(
                mac: thisMac,
                name: count.machine,
                needs: count.needs == 0 ? "nothing needs you" : counted(count.needs),
                unfolded: open,
                lines: open ? lines(heard[key], reading: seen.flying[key] != nil) : [],
                under: !others.isEmpty && count.machine != thisMac,
                far: false
            )
        }
        let own = here.filter { !$0.under }
        let guests = here.filter(\.under)
        return own + guests + others.flatMap { far($0, document.needs) }
    }

    static func far(_ mac: String, _ needs: [Need]) -> [Machine] {
        let of: [String] = needs.filter { $0.from == mac }.map(\.machine)
        let guests: [String] = firsts(of).filter { $0 != mac }
        return ([mac] + guests).map { name in
            let count = of.filter { $0 == name }.count
            return Machine(
                mac: mac, name: name, needs: count == 0 ? "" : counted(count), unfolded: false, lines: [],
                under: name != mac, far: true
            )
        }
    }

    static func counted(_ needs: Int) -> String {
        needs == 1 ? "1 need" : "\(needs) needs"
    }

    static func firsts(_ names: [String]) -> [String] {
        names.enumerated().filter { names.firstIndex(of: $1) == $0 }.map(\.element)
    }

    // invariant: nothing is read of a stopped machine: a line an older engine still says of it is of when it ran.
    static func lines(_ heard: Heard?, reading: Bool) -> [String] {
        switch read(heard, Overview.shape, as: Overview.self) {
        case .waiting:
            return ["Reading its overview"]
        case let .read(document):
            if document.stopped == true { return ["Stopped"] }
            return document.lines.isEmpty ? ["Its pages say nothing yet"] : document.lines.map { "\($0.title): \($0.says)" }
        case _ where reading:
            return ["Reading its overview"]
        case let .failed(said):
            return [said.when]
        case .absent, .lost:
            return ["Its overview could not be read"]
        case .foreign:
            return ["Its overview is in a form this panel does not read"]
        }
    }

    // value: how long before `now` a moment is, in the largest whole unit that is not zero: seconds, minutes or hours.
    static func age(_ now: Date, _ then: Date) -> String {
        let seconds = max(0, Int(now.timeIntervalSince(then)))
        if seconds < 60 {
            return "\(seconds) s"
        }
        return seconds < 3600 ? "\(seconds / 60) min" : "\(seconds / 3600) h"
    }

    // value: the time the engine started, said in hours and minutes of the Mac's zone; a time it does not write as
    // value: RFC 3339 is said as written.
    static func time(_ since: String, zone: TimeZone) -> String {
        let parser = ISO8601DateFormatter()
        parser.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        guard let date = parser.date(from: since) ?? plain.date(from: since) else { return since }
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = zone
        format.dateFormat = "HH:mm"
        return format.string(from: date)
    }

    // value: the panel as lines of text, the form its stories are proved in: every word it draws, every symbol it
    // value: names, and what each row offers.
    public func written() -> [String] {
        var lines = ["item: \(item.form.rawValue)\(item.dimmed ? ", dimmed" : "") · \"\(item.label)\""]
        lines.append("header: \(header.line)\(header.under.map { " · \($0)" } ?? "")")
        if let notice {
            lines.append("notice: \(notice)")
        }
        if !rows.isEmpty {
            lines.append("needs:")
            for row in rows {
                lines.append("  [\(row.symbol)] \(row.says)")
                lines.append("    at: \(row.place)\(row.unread ? " · its check could not be read" : "")")
                if !row.repair.isEmpty {
                    lines.append("    repair: \(row.repair)")
                }
                lines.append("    acts: \(row.acts.map(\.rawValue).joined(separator: ", "))")
            }
        }
        if !machines.isEmpty {
            lines.append("machines:")
            for machine in machines {
                let mark = (machine.under ? "  " : "") + (machine.far ? "-" : machine.unfolded ? "v" : ">")
                lines.append("  \(mark) \(machine.name)\(machine.needs.isEmpty ? "" : " · \(machine.needs)")")
                lines.append(contentsOf: machine.lines.map { "    \($0)" })
            }
        }
        lines.append("footer: \(footer.joined(separator: ", "))")
        return lines
    }
}
