import Foundation

// value: a failure as the engine carries it across processes (`packages/core/kernel/command/wire.go`, `carried`): its code, what
// value: it is about in words, the repair, and the words of its cause.
public struct Said: Equatable {
    public let code: String
    public let when: String
    public let repair: String
    public let said: String
}

// value: what one call asked of the engine came back as: its answer's document, the failure it answered, nobody at the
// value: engine's socket, or a call lost on the way.
public enum Heard: Equatable {
    case answer(Data)
    case failure(Said)
    case absent(String)
    case lost(String)

    // value: how the process hands a call's end to the panel: the last line the engine wrote, nobody answered, or lost.
    public static let line: UInt32 = 0
    public static let nobody: UInt32 = 1
    public static let broken: UInt32 = 2

    // invariant: a line is the engine's last line of a call, `answer` or `failure`; any other line is the call lost,
    // invariant: never drawn as an answer.
    public static func of(kind: UInt32, text: String) -> Heard {
        switch kind {
        case line:
            return fromLine(Data(text.utf8))
        case nobody:
            return .absent(text)
        default:
            return .lost(text)
        }
    }

    public static func fromLine(_ raw: Data) -> Heard {
        guard let object = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] else {
            return .lost("a line of the engine is no JSON object")
        }
        if let answer = object["answer"], object.count == 1,
           let data = try? JSONSerialization.data(withJSONObject: answer, options: [.fragmentsAllowed]) {
            return .answer(data)
        }
        if let failure = object["failure"] as? [String: Any], object.count == 1,
           let code = failure["code"] as? String, let when = failure["when"] as? String {
            return .failure(Said(
                code: code,
                when: when,
                repair: failure["repair"] as? String ?? "",
                said: failure["said"] as? String ?? ""
            ))
        }
        return .lost("a line of the engine is neither an answer nor a failure")
    }
}

// value: the words a document holds, nested: an object's words, a list of one shape, a map of names to one shape, or
// value: a value with no words of its own.
public indirect enum Shape {
    case object([String: Shape])
    case list(Shape)
    case map(Shape)
    case value
}

// invariant: a word the panel does not know is passed over, so an engine that says more is still read. A word it does
// invariant: know is held to its form, and one it draws may not be missing: such an answer is refused whole, never drawn
// invariant: half read.
func fits(_ value: Any, _ shape: Shape) -> Bool {
    switch shape {
    case .value:
        return !(value is [String: Any]) && !(value is [Any])
    case let .list(each):
        if value is NSNull { return true }
        guard let items = value as? [Any] else { return false }
        return items.allSatisfy { fits($0, each) }
    case let .map(each):
        guard let items = value as? [String: Any] else { return false }
        return items.values.allSatisfy { fits($0, each) }
    case let .object(words):
        guard let items = value as? [String: Any] else { return false }
        return items.allSatisfy { key, item in
            guard let held = words[key] else { return true }
            return item is NSNull || fits(item, held)
        }
    }
}

// value: a document as the panel can draw it: not heard yet, read whole, refused by the engine, nobody there, the call
// value: lost, or an answer in a form this panel does not read.
public enum Read<Document> {
    case waiting
    case read(Document)
    case failed(Said)
    case absent(String)
    case lost(String)
    case foreign(String)
}

func read<Document: Decodable>(_ heard: Heard?, _ shape: Shape, as _: Document.Type) -> Read<Document> {
    switch heard {
    case .none:
        return .waiting
    case let .failure(said)?:
        return .failed(said)
    case let .absent(at)?:
        return .absent(at)
    case let .lost(why)?:
        return .lost(why)
    case let .answer(data)?:
        guard let raw = try? JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]), fits(raw, shape) else {
            return .foreign("its answer holds a word in a form this panel does not read")
        }
        do {
            return .read(try JSONDecoder().decode(Document.self, from: data))
        } catch {
            return .foreign("its answer lacks a word this panel reads")
        }
    }
}
