import Foundation

// value: how the panel's reads are asked: a call by its name, its input, and what is done with its end, handed back once.
public typealias Asker = (String, [String: String], @escaping (Heard) -> Void) -> Void

// value: what the panel knows of its reads beside their answers: when each read still in flight was asked, when each was
// value: last answered by the engine, an answer or a failure, and the moment it is drawn.
public struct Seen: Equatable {
    public let flying: [String: Date]
    public let answered: [String: Date]
    public let at: Date

    public init(flying: [String: Date] = [:], answered: [String: Date] = [:], at: Date = Date(timeIntervalSince1970: 0)) {
        self.flying = flying
        self.answered = answered
        self.at = at
    }
}

// invariant: one read of a kind is in flight at a time (LAT-2, state-and-latency section 6.10): a tick, an opening or an
// invariant: unfold that finds the same read still running asks nothing, and the answer before it stays held, so a read
// invariant: slower than the cadence never piles up calls on the engine and is never drawn as an engine gone. An act owes
// invariant: one more read of each read in flight, asked the moment that one ends, so what the act changed is read by a
// invariant: call asked after it.
public final class Flights {
    let asking: Asker
    let clock: () -> Date
    public private(set) var heard: [String: Heard] = [:]
    var flying: [String: Date] = [:]
    var answered: [String: Date] = [:]
    var owed: Set<String> = []
    public var changed: () -> Void = {}

    public init(asking: @escaping Asker, clock: @escaping () -> Date = Date.init) {
        self.asking = asking
        self.clock = clock
    }

    public var seen: Seen {
        Seen(flying: flying, answered: answered, at: clock())
    }

    public func refresh(unfolded: [String], owing: Bool = false) {
        fly(Call.status, [:], owing: owing)
        fly(Call.needs, [:], owing: owing)
        for machine in unfolded {
            read(machine, owing: owing)
        }
    }

    public func read(_ machine: String, owing: Bool = false) {
        fly(Call.overview, ["machine": machine], owing: owing)
    }

    func fly(_ call: String, _ input: [String: String], owing: Bool) {
        let key = Call.key(call, machine: input["machine"])
        guard flying[key] == nil else {
            if owing {
                owed.insert(key)
            }
            return
        }
        flying[key] = clock()
        asking(call, input) { [weak self] heard in
            guard let self else { return }
            flying[key] = nil
            self.heard[key] = heard
            switch heard {
            case .answer, .failure:
                answered[key] = clock()
            case .absent, .lost:
                break
            }
            changed()
            if owed.remove(key) != nil {
                fly(call, input, owing: false)
            }
        }
    }
}
