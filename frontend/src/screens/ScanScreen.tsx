import { useState } from "react";
import {
  Camera,
  Check,
  ClipboardList,
  Sparkles,
  Upload,
  UserRound,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import type { Consultation } from "../types";

type Quality = { passed: boolean; score: number; retakeGuidance: string[] };

export function ScanScreen({
  consultation,
  onBack,
  onCapture,
  onDone,
  onImage,
  onQualityCheck,
}: {
  consultation: Consultation;
  onBack: () => void;
  onCapture: (view: string) => void;
  onDone: () => void;
  onImage: (image: string) => void;
  onQualityCheck: (image: string) => Promise<Quality>;
}) {
  const [active, setActive] = useState(0);
  const [captured, setCaptured] = useState<string[]>([]);
  const [imagePreview, setImagePreview] = useState("");
  const [quality, setQuality] = useState<Quality | null>(null);
  const [checking, setChecking] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const views = ["front", "left", "right", "back"];
  const requiredCount = views.slice(0, 3).filter(view => captured.includes(view)).length;
  const capture = (view: string) => {
    if (!captured.includes(view)) {
      setCaptured([...captured, view]);
      onCapture(view);
    }
    if (active < 2) setActive(active + 1);
  };
  const readImage = async (file?: File) => {
    if (!file) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const image = dataUrl.split(",")[1] || "";
    setImagePreview(dataUrl);
    onImage(image);
    setChecking(true);
    try {
      setQuality(await onQualityCheck(image));
    } finally {
      setChecking(false);
    }
  };
  const analyze = async () => {
    if (analyzing) return;
    setAnalyzing(true);
    try {
      await onDone();
    } finally {
      setAnalyzing(false);
    }
  };
  return (
    <section className="page scan">
      <ShellTitle
        eyebrow="Step 2 of 3"
        title="Scan"
        copy={
          <span>
            Scanning <b>{consultation.guestName}</b> · keep the camera at eye
            level.
          </span>
        }
        back="Back to intake"
        onBack={onBack}
      />
      {analyzing && (
        <section className="panel analysis-progress" role="status">
          <div className="analysis-spinner">
            <Sparkles size={20} />
          </div>
          <label>03 · ANALYSIS IN PROGRESS</label>
          <h2>Building your consultation view.</h2>
          <p>
            We are reviewing the captured scan and preparing a stylist-friendly
            result.
          </p>
          <div className="analysis-steps">
            <span className="complete">
              <Check size={14} />
              Scan received
            </span>
            <span className="active">
              <i />
              Checking image quality
            </span>
            <span>
              <i />
              Reading visible hair signals
            </span>
            <span>
              <i />
              Preparing recommendations
            </span>
          </div>
          <small>
            This can take a few moments. Please keep this screen open.
          </small>
        </section>
      )}
      <div className={analyzing ? "halo-consultation-grid is-analyzing" : "halo-consultation-grid"}>
        <section className="panel camera-panel">
          <h2 className="halo-consultation-title">Photo capture</h2>
          <div className="camera">
            <div className="camera-top">
              <span>
                {imagePreview
                  ? "IMAGE READY FOR REVIEW"
                  : "STUDIO CAMERA · READY"}
              </span>
              <small>
                <i />
                {imagePreview ? "Selected" : "Ready"}
              </small>
            </div>
            {imagePreview ? (
              <img
                className="scan-image-preview"
                src={imagePreview}
                alt="Selected consultation source"
              />
            ) : (
              <div className="face-guide">
                <UserRound size={49} />
                <h2>
                  {views[active][0].toUpperCase() + views[active].slice(1)} view
                </h2>
                <p>
                  Centre the face inside the guide, then
                  <br />
                  hold still for one breath.
                </p>
              </div>
            )}
          </div>
            <button
              className="capture"
              disabled={analyzing}
              onClick={() => capture(views[active])}
            >
              <ClipboardList size={15} />
              Mark {views[active]} captured
            </button>
          <div className="image-actions">
            <label className="soft">
              <Upload size={15} />
              Upload image
              <input
                disabled={analyzing}
                type="file"
                accept="image/*"
                onChange={(event) => void readImage(event.target.files?.[0])}
              />
            </label>
            <label className="soft">
              <Camera size={15} />
              Take photo
              <input
                disabled={analyzing}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(event) => void readImage(event.target.files?.[0])}
              />
            </label>
          </div>
          {checking && <p className="ai-checking">Checking image quality...</p>}
          {quality && (
            <div
              className={
                quality.passed ? "quality-result passed" : "quality-result"
              }
            >
              <b>
                {quality.passed
                  ? `Image quality ready · ${quality.score}/100`
                  : "Retake recommended"}
              </b>
              {!quality.passed &&
                quality.retakeGuidance.map((item) => (
                  <small key={item}>{item}</small>
                ))}
            </div>
          )}
        </section>
        <div className="halo-consultation-stack">
          <section className="panel">
            <h2 className="halo-consultation-title">Consent and privacy</h2>
            <p>Ask the guest for permission before taking or uploading a photo. Images are sent to the protected AI service for quality checks.</p>
          </section>
          <section className="panel quality">
            <h2 className="halo-consultation-title">Photo guidelines</h2>
            {[
              "Face centred in the guide",
              "Even natural light",
              "Hair visible at the sides",
            ].map((x) => (
              <p key={x}>
                <i />
                <span>{x}</span>
              </p>
            ))}
          </section>
        </div>
        <div className="halo-consultation-stack">
          <section className="panel progress">
            <h2 className="halo-consultation-title">Scan progress</h2>
            <strong aria-live="polite">{requiredCount} of 3 required views captured</strong>
            <div className="progress-line">
              <i
                style={{ width: `${(requiredCount / 3) * 100}%` }}
              />
            </div>
            {views.map((view, i) => (
              <button
                disabled={analyzing}
                key={view}
                className={active === i ? "view-row active" : "view-row"}
                onClick={() => setActive(i)}
              >
                <span>
                  {captured.includes(view) ? <Check size={15} /> : i + 1}
                </span>
                <div>
                  <b>{view[0].toUpperCase() + view.slice(1)} view</b>
                  <small>
                    {captured.includes(view)
                      ? "Captured"
                      : active === i
                        ? "Ready to capture"
                        : view === "back"
                          ? "Optional"
                          : "Waiting"}
                  </small>
                </div>
                <i />
              </button>
            ))}
          </section>
          <section className="panel halo-consultation-review">
            <h2 className="halo-consultation-title">Consultation report</h2>
          <button
            className="primary wide"
            aria-busy={analyzing}
            disabled={
              analyzing ||
              !["front", "left", "right"].every((view) =>
                captured.includes(view),
              )
            }
            onClick={() => void analyze()}
          >
            {analyzing ? "Analyzing scan..." : "Analyze image"}{" "}
            <Sparkles size={16} />
          </button>
          <small className="disclaimer">
            This is a visual estimate to support a stylist conversation. It is
            not a diagnosis.
          </small>
          </section>
        </div>
      </div>
    </section>
  );
}
