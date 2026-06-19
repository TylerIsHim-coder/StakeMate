import AVFoundation
import UIKit
import React

@objc(PushUpCounterView)
final class PushUpCounterView: UIView {
  @objc var onRepCountChange: RCTDirectEventBlock?
  @objc var cameraPosition: NSString = "back" {
    didSet { restartCameraIfNeeded() }
  }
  @objc var active: Bool = true {
    didSet { active ? startSession() : stopSession() }
  }
  @objc var countingEnabled: Bool = false {
    didSet { counter.isCountingEnabled = countingEnabled }
  }

  private let counter = PushUpCounter()
  private let previewView = UIView()
  private var previewLayer: AVCaptureVideoPreviewLayer?
  private var captureSession: AVCaptureSession?
  private let sessionQueue = DispatchQueue(label: "com.notch.pushup.camera")
  private var isConfigured = false

  override init(frame: CGRect) {
    super.init(frame: frame)
    setupUI()
    setupCounter()
  }

  required init?(coder: NSCoder) {
    super.init(coder: coder)
    setupUI()
    setupCounter()
  }

  deinit {
    stopSession()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    previewView.frame = bounds
    previewLayer?.frame = previewView.bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window != nil {
      startSession()
    } else {
      stopSession()
    }
  }

  private func setupUI() {
    backgroundColor = .black
    previewView.backgroundColor = .black
    addSubview(previewView)
  }

  private func setupCounter() {
    counter.onRepCountChange = { [weak self] count in
      guard let self else { return }
      DispatchQueue.main.async {
        self.onRepCountChange?(["count": count])
      }
    }
  }

  private func restartCameraIfNeeded() {
    guard isConfigured else { return }
    stopSession()
    isConfigured = false
    startSession()
  }

  private func startSession() {
    guard active else { return }

    AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
      guard granted, let self else { return }
      self.sessionQueue.async {
        self.configureSession()
      }
    }
  }

  private func stopSession() {
    sessionQueue.async { [weak self] in
      guard let self, let session = self.captureSession else { return }
      if session.isRunning {
        session.stopRunning()
      }
    }
  }

  private func configureSession() {
    let session = AVCaptureSession()
    session.beginConfiguration()
    session.sessionPreset = .high

    let position: AVCaptureDevice.Position = cameraPosition == "front" ? .front : .back
    guard
      let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position),
      let input = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(input)
    else {
      session.commitConfiguration()
      return
    }

    session.addInput(input)

    let output = AVCaptureVideoDataOutput()
    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
    output.alwaysDiscardsLateVideoFrames = true
    output.setSampleBufferDelegate(self, queue: sessionQueue)

    guard session.canAddOutput(output) else {
      session.commitConfiguration()
      return
    }
    session.addOutput(output)

    if let connection = output.connection(with: .video) {
      if connection.isVideoOrientationSupported {
        connection.videoOrientation = .portrait
      }
      if position == .front, connection.isVideoMirroringSupported {
        connection.isVideoMirrored = true
      }
    }

    session.commitConfiguration()
    captureSession = session
    isConfigured = true

    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      let layer = AVCaptureVideoPreviewLayer(session: session)
      layer.videoGravity = .resizeAspectFill
      layer.frame = self.previewView.bounds
      self.previewView.layer.sublayers?.forEach { $0.removeFromSuperlayer() }
      self.previewView.layer.addSublayer(layer)
      self.previewLayer = layer
    }

    session.startRunning()
  }

  private func imageOrientation() -> CGImagePropertyOrientation {
    cameraPosition == "front" ? .leftMirrored : .right
  }
}

extension PushUpCounterView: AVCaptureVideoDataOutputSampleBufferDelegate {
  func captureOutput(
    _ output: AVCaptureOutput,
    didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    counter.process(sampleBuffer: sampleBuffer, orientation: imageOrientation())
  }
}
