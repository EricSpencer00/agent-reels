import Foundation
import Security

struct Mac: Codable, Equatable {
    let url: URL
    let token: String

    struct Failure: LocalizedError { let errorDescription: String? }

    static func pair(_ link: String) async throws -> Mac {
        guard let c = URLComponents(string: link.trimmingCharacters(in: .whitespacesAndNewlines)), c.scheme == "https", c.host != nil,
              let code = c.queryItems?.first(where: { $0.name == "pair" })?.value,
              let url = URL(string: "https://\(c.host!)\(c.port.map { ":\($0)" } ?? "")/")
        else { throw Failure(errorDescription: "That isn’t a pairing link") }
        let data = try await send(url, "pair", ["code": code], token: nil)
        struct Reply: Decodable { let token: String }
        let mac = Mac(url: url, token: try JSONDecoder().decode(Reply.self, from: data).token)
        saved = mac
        return mac
    }

    func post(_ path: String, _ body: [String: String]) async throws {
        _ = try await Self.send(url, path, body, token: token)
    }

    private static func send(_ url: URL, _ path: String, _ body: [String: String], token: String?) async throws -> Data {
        var r = URLRequest(url: url.appending(path: "api/\(path)"), timeoutInterval: 15)
        r.httpMethod = "POST"
        r.httpShouldHandleCookies = false
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "authorization") }
        r.httpBody = try JSONEncoder().encode(body)
        let (data, response) = try await URLSession.shared.data(for: r)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else {
            throw Failure(errorDescription: (try? JSONDecoder().decode([String: String].self, from: data))?["error"] ?? "Your Mac didn’t answer")
        }
        return data
    }

    private static let query: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "mac"]
    static var saved: Mac? {
        get {
            var out: CFTypeRef?
            guard SecItemCopyMatching(query.merging([kSecReturnData: true]) { a, _ in a } as CFDictionary, &out) == errSecSuccess,
                  let data = out as? Data else { return nil }
            return try? JSONDecoder().decode(Mac.self, from: data)
        }
        set {
            SecItemDelete(query as CFDictionary)
            guard let newValue, let data = try? JSONEncoder().encode(newValue) else { return }
            SecItemAdd(query.merging([kSecValueData: data, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { a, _ in a } as CFDictionary, nil)
        }
    }
}
