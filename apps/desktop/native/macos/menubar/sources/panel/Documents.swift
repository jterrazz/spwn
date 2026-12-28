import Foundation

// value: the documents the panel reads, word for word as the engine's contracts write them: `engine.status`
// value: (`packages/core/engine/engine/contract/status.ts`), `needs.list` (`packages/core/engine/findings/contract/findings.ts`) and
// value: `overview.read` (`packages/core/machine/overview/contract/overview.ts`). Each shape lists every word of its contract, and
// value: `specs/architecture/panel` fails on one it does not.
public enum Call {
    public static let status = "engine.status"
    public static let needs = "needs.list"
    public static let fix = "needs.fix"
    public static let clear = "needs.clear"
    public static let overview = "overview.read"

    // value: the key a call's answer is held under: the call, and the machine it reads when it reads one.
    public static func key(_ call: String, machine: String? = nil) -> String {
        machine.map { "\(call) \($0)" } ?? call
    }
}

struct Status: Decodable {
    let open: Bool
    let pid: Int
    let since: String
    let socket: String
    let refused: String?
    let repair: String?

    static let shape = Shape.object([
        "open": .value, "outdated": .value, "pid": .value, "refused": .value, "repair": .value, "since": .value,
        "socket": .value,
    ])
}

// invariant: Go writes an empty list or map as `null`, so a list or a map the engine leaves empty is read as empty.
extension KeyedDecodingContainer {
    func many<Item: Decodable>(_ key: Key) throws -> [Item] {
        try decodeIfPresent([Item].self, forKey: key) ?? []
    }
}

struct Fix: Decodable {
    let call: String
    let arguments: [String: String]

    enum CodingKeys: String, CodingKey { case call, arguments }

    init(from decoder: Decoder) throws {
        let words = try decoder.container(keyedBy: CodingKeys.self)
        call = try words.decode(String.self, forKey: .call)
        arguments = try words.decodeIfPresent([String: String].self, forKey: .arguments) ?? [:]
    }
}

struct Need: Decodable {
    let id: String
    let from: String
    let machine: String
    let check: String
    let tone: String
    let says: String
    let repair: String
    let fix: Fix?
    let unread: Bool
    let cleared: Bool
}

struct Count: Decodable {
    let machine: String
    let needs: Int
}

struct Needs: Decodable {
    let needs: [Need]
    let counts: [Count]

    enum CodingKeys: String, CodingKey { case needs, counts }

    init(from decoder: Decoder) throws {
        let words = try decoder.container(keyedBy: CodingKeys.self)
        needs = try words.many(.needs)
        counts = try words.many(.counts)
    }

    static let shape = Shape.object([
        "needs": .list(.object([
            "id": .value, "from": .value, "machine": .value, "check": .value, "tone": .value, "says": .value,
            "repair": .value, "unread": .value, "cleared": .value,
            "fix": .object(["call": .value, "arguments": .map(.value)]),
        ])),
        "counts": .list(.object(["machine": .value, "needs": .value])),
        "at": .value,
    ])
}

struct Brief: Decodable {
    let page: String
    let title: String
    let says: String
}

struct MachineNeed: Decodable {
    let id: String
    let check: String
    let tone: String
    let says: String
    let repair: String
    let fixes: Bool
    let unread: Bool
}

struct Overview: Decodable {
    let machine: String
    let needs: [MachineNeed]
    let lines: [Brief]
    let stopped: Bool?

    enum CodingKeys: String, CodingKey { case machine, needs, lines, stopped }

    init(from decoder: Decoder) throws {
        let words = try decoder.container(keyedBy: CodingKeys.self)
        machine = try words.decode(String.self, forKey: .machine)
        needs = try words.many(.needs)
        lines = try words.many(.lines)
        stopped = try words.decodeIfPresent(Bool.self, forKey: .stopped)
    }

    static let shape = Shape.object([
        "machine": .value,
        "needs": .list(.object([
            "id": .value, "check": .value, "tone": .value, "says": .value, "repair": .value, "fixes": .value,
            "unread": .value,
        ])),
        "lines": .list(.object(["page": .value, "title": .value, "says": .value])),
        "verdict": .object(["says": .value, "differ": .value, "unread": .value]),
        "stopped": .value,
        "cpus": .value,
        "memory": .value,
        "title": .value,
    ])
}
