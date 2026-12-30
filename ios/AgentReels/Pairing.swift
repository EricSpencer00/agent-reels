import AVFoundation
import SwiftUI

struct Pairing: View {
    let done: (Mac) -> Void
    @State private var link = ""
    @State private var error: String?
    @State private var busy = false
    @State private var scanning = false
    @State private var demo = false

    var body: some View {
        VStack(spacing: 14) {
            Spacer()
            Image("Runner").resizable().frame(width: 112, height: 112).accessibilityHidden(true)
            Text("Agent Reels").font(.largeTitle.bold())
            Spacer()
            Text("On your Mac, run").foregroundStyle(.secondary)
            Text("npx github:EricSpencer00/agent-reels phone").font(.footnote.monospaced()).textSelection(.enabled)
                .padding(12).frame(maxWidth: .infinity).background(.white.opacity(0.1), in: .rect(cornerRadius: 12))
            if let error { Text(error).foregroundStyle(.red).multilineTextAlignment(.center) }
            Button { scanning = true } label: { Text("Scan the code").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent)
            HStack {
                TextField("Or paste the link", text: $link).textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                    .onSubmit { pair(link) }
                if !link.isEmpty { Button("Pair") { pair(link) } }
            }
            .padding(12).background(.white.opacity(0.1), in: .rect(cornerRadius: 12))
            Button("Watch the demo") { demo = true }.padding(.top, 6)
        }
        .controlSize(.large).padding(24).disabled(busy).frame(maxWidth: .infinity, maxHeight: .infinity).background(.black)
        .fullScreenCover(isPresented: $demo) { Feed(mac: nil) { demo = false } }
        .sheet(isPresented: $scanning) { Scanner { scanning = false; pair($0) }.ignoresSafeArea() }
    }

    private func pair(_ text: String) {
        busy = true
        error = nil
        Task {
            do { done(try await Mac.pair(text)) } catch { self.error = error.localizedDescription }
            busy = false
        }
    }
}

private struct Scanner: UIViewControllerRepresentable {
    let found: (String) -> Void
    func makeUIViewController(context: Context) -> Camera { Camera(found: found) }
    func updateUIViewController(_: Camera, context: Context) {}

    final class Camera: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
        private let session = AVCaptureSession()
        private let found: (String) -> Void
        private var preview: AVCaptureVideoPreviewLayer?
        private var hit = false
        init(found: @escaping (String) -> Void) { self.found = found; super.init(nibName: nil, bundle: nil) }
        required init?(coder: NSCoder) { nil }

        override func viewDidLoad() {
            super.viewDidLoad()
            view.backgroundColor = .black
            guard let device = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: device), session.canAddInput(input) else { return }
            session.addInput(input)
            let output = AVCaptureMetadataOutput()
            session.addOutput(output)
            output.setMetadataObjectsDelegate(self, queue: .main)
            output.metadataObjectTypes = [.qr]
            let layer = AVCaptureVideoPreviewLayer(session: session)
            layer.videoGravity = .resizeAspectFill
            view.layer.addSublayer(layer)
            preview = layer
            DispatchQueue.global().async { [session] in session.startRunning() }
        }
        override func viewDidLayoutSubviews() { super.viewDidLayoutSubviews(); preview?.frame = view.bounds }
        override func viewWillDisappear(_ animated: Bool) { super.viewWillDisappear(animated); session.stopRunning() }
        func metadataOutput(_: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from _: AVCaptureConnection) {
            guard !hit, let text = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue else { return }
            hit = true
            found(text)
        }
    }
}
