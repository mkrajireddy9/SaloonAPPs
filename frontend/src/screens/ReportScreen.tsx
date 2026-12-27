import { useEffect, useState } from "react";
import { Check, Heart, ImagePlus, Sparkles } from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import type { Consultation, Report } from "../types";

export function ReportScreen({
  consultation,
  report,
  onBack,
  onSave,
  onGeneratePreview,
}: {
  consultation: Consultation;
  report: Report;
  onBack: () => void;
  onSave: (data: {
    selectedStyle: string;
    selectedServices: string[];
    afterImage: string;
  }) => Promise<void>;
  onGeneratePreview: (
    styleName: string,
    provider: "gemini" | "pollinations",
  ) => Promise<{ previewImage: string }>;
}) {
  const [selectedStyle, setSelectedStyle] = useState(
    consultation.selectedStyle || report.recommendations[0].name,
  );
  const [imageProvider, setImageProvider] = useState<"gemini" | "pollinations">(
    "gemini",
  );
  const [generating, setGenerating] = useState(false);
  const [previewReady, setPreviewReady] = useState(
    Boolean(consultation.afterImage),
  );
  const [previewImage, setPreviewImage] = useState(
    consultation.afterImage || "",
  );
  const [favorite, setFavorite] = useState(false);
  const [services, setServices] = useState<string[]>(
    consultation.selectedServices || [],
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(consultation.status === "saved");
  const [saveError, setSaveError] = useState("");
  const [previewError, setPreviewError] = useState("");
  const previewImages: Record<string, string> = {
    "Soft textured lob": "/images/hair-lob.svg",
    "Airy collarbone layers": "/images/hair-airy.svg",
    "Long side-swept fringe": "/images/hair-gloss.svg",
  };
  useEffect(() => {
    setImageProvider("pollinations");
  }, []);
  const createLocalPreview = async (styleName: string) => {
    if (!consultation.beforeImage) return "";
    const source = new Image();
    source.src = `data:image/jpeg;base64,${consultation.beforeImage}`;
    await new Promise<void>((resolve, reject) => {
      source.onload = () => resolve();
      source.onerror = () =>
        reject(new Error("source image could not be read"));
    });
    const canvas = document.createElement("canvas");
    const width = source.naturalWidth || 900;
    const height = source.naturalHeight || 900;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas unavailable");
    context.drawImage(source, 0, 0, width, height);
    const cx = width / 2;
    const top = height * 0.08;
    const hairWidth =
      width *
      (styleName.toLowerCase().includes("pixie")
        ? 0.36
        : styleName.toLowerCase().includes("bob") ||
            styleName.toLowerCase().includes("lob")
          ? 0.48
          : 0.58);
    const hairHeight =
      height *
      (styleName.toLowerCase().includes("short") ||
      styleName.toLowerCase().includes("pixie")
        ? 0.34
        : 0.52);
    context.save();
    context.globalAlpha = 0.78;
    context.fillStyle = "#2d211f";
    context.beginPath();
    context.moveTo(cx - hairWidth / 2, top + hairHeight * 0.45);
    context.bezierCurveTo(
      cx - hairWidth * 0.58,
      top - hairHeight * 0.08,
      cx + hairWidth * 0.58,
      top - hairHeight * 0.08,
      cx + hairWidth / 2,
      top + hairHeight * 0.45,
    );
    context.bezierCurveTo(
      cx + hairWidth * 0.42,
      top + hairHeight,
      cx + hairWidth * 0.34,
      top + hairHeight,
      cx + hairWidth * 0.3,
      top + hairHeight * 0.72,
    );
    context.lineTo(cx + hairWidth * 0.22, top + hairHeight * 0.35);
    context.bezierCurveTo(
      cx + hairWidth * 0.12,
      top + hairHeight * 0.15,
      cx - hairWidth * 0.12,
      top + hairHeight * 0.15,
      cx - hairWidth * 0.22,
      top + hairHeight * 0.35,
    );
    context.lineTo(cx - hairWidth * 0.3, top + hairHeight * 0.72);
    context.bezierCurveTo(
      cx - hairWidth * 0.34,
      top + hairHeight,
      cx - hairWidth * 0.42,
      top + hairHeight,
      cx - hairWidth / 2,
      top + hairHeight * 0.45,
    );
    context.closePath();
    context.fill();
    context.globalAlpha = 0.38;
    context.strokeStyle = "#120f10";
    context.lineWidth = Math.max(3, width * 0.008);
    const sides =
      styleName.toLowerCase().includes("short") ||
      styleName.toLowerCase().includes("pixie")
        ? 1
        : 3;
    for (let index = 0; index < sides; index += 1) {
      const offset = index * width * 0.055;
      context.beginPath();
      context.moveTo(cx - hairWidth * 0.38 - offset, top + hairHeight * 0.3);
      context.quadraticCurveTo(
        cx - hairWidth * 0.52 - offset,
        top + hairHeight * 0.7,
        cx - hairWidth * 0.38 - offset,
        top + hairHeight * 0.98,
      );
      context.stroke();
      context.beginPath();
      context.moveTo(cx + hairWidth * 0.38 + offset, top + hairHeight * 0.3);
      context.quadraticCurveTo(
        cx + hairWidth * 0.52 + offset,
        top + hairHeight * 0.7,
        cx + hairWidth * 0.38 + offset,
        top + hairHeight * 0.98,
      );
      context.stroke();
    }
    context.restore();
    return canvas.toDataURL("image/jpeg", 0.88);
  };
  const generatePreview = async () => {
    setGenerating(true);
    setPreviewReady(false);
    setPreviewError("");
    try {
      const result = await onGeneratePreview(selectedStyle, imageProvider);
      setPreviewImage(result.previewImage || "");
      setPreviewReady(Boolean(result.previewImage));
    } catch {
      setPreviewError(
        imageProvider === "pollinations"
          ? "Free AI preview could not be generated. Check Pollinations setup or try Gemini."
          : "Gemini preview could not be generated. Check your Gemini quota or try Free AI.",
      );
    } finally {
      setGenerating(false);
    }
  };
  const saveResult = async () => {
    setSaving(true);
    setSaveError("");
    try {
      await onSave({
        selectedStyle,
        selectedServices: services,
        afterImage:
          previewImage ||
          previewImages[selectedStyle] ||
          "/images/hair-lob.svg",
      });
      setSaved(true);
    } catch {
      setSaveError("Could not save this result. Please try again.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="page report">
      <ShellTitle
        eyebrow="Step 3 of 3"
        title={`${consultation.guestName}’s consultation report`}
        copy="A conversation starter based on the scan and your intake notes. Your eye is the final word."
        back="Back to scan"
        onBack={onBack}
        action={
          <span className="ready-pill">ESTIMATE READY · REVIEW TOGETHER</span>
        }
      />
      <div className="halo-consultation-grid">
          <section className="panel visible">
            <h2 className="halo-consultation-title">Hair condition summary</h2>
            {consultation.beforeImage && (
              <img className="halo-consultation-source" alt="Consultation photo" src={`data:image/jpeg;base64,${consultation.beforeImage}`} />
            )}
            <div className="feature-box">
              <label>FACE SHAPE ESTIMATE</label>
              <strong>{report.faceShape}</strong>
            </div>
            <div className="metrics">
              {[
                ["TEXTURE", report.texture],
                ["LENGTH", report.length],
                ["DENSITY", report.density],
                ["VISIBLE CONDITION", report.visibleCondition],
              ].map(([label, value]) => (
                <div key={label}>
                  <label>{label}</label>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </section>
          <section className="panel signals">
            <h2 className="halo-consultation-title">Observed concerns</h2>
            {report.signals.map((signal) => (
              <div className="signal" key={signal.label}>
                <i />
                <div>
                  <b>
                    {signal.label} <small>{signal.level}</small>
                  </b>
                  <p>{signal.note}</p>
                </div>
              </div>
            ))}
          </section>
          <section className="panel service-recommendations">
            <h2 className="halo-consultation-title">Suggested services</h2>
            {report.services.map((service) => (
              <button
                className={
                  services.includes(service.name)
                    ? "service-option selected"
                    : "service-option"
                }
                aria-pressed={services.includes(service.name)}
                key={service.name}
                onClick={() =>
                  setServices(
                    services.includes(service.name)
                      ? services.filter((item) => item !== service.name)
                      : [...services, service.name],
                  )
                }
              >
                <span>
                  <b>{service.name}</b>
                  <small>{service.reason}</small>
                </span>
                {services.includes(service.name) ? (
                  <Check size={16} />
                ) : (
                  <span className="service-add">+</span>
                )}
              </button>
            ))}
          </section>

          <section className="panel recommendations">
            <div className="panel-head">
              <div>
                <label>RANKED RECOMMENDATIONS</label>
                <h2>AI hairstyle suggestions</h2>
              </div>
              <small>
                Based on goal: <b>{consultation.goal}</b>
              </small>
            </div>
            <div className="halo-consultation-gallery">
            {report.recommendations.map((recommendation, i) => (
              <div
                className="recommendation selectable"
                key={recommendation.name}
                role="button"
                tabIndex={0}
                aria-pressed={selectedStyle === recommendation.name}
                onClick={() => setSelectedStyle(recommendation.name)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ")
                    setSelectedStyle(recommendation.name);
                }}
              >
                <span className="rank">{i + 1}</span>
                <div>
                  <b>
                    {recommendation.name} <em>{recommendation.tag}</em>
                  </b>
                  <p>{recommendation.description}</p>
                  <div>
                    {recommendation.chips.map((chip) => (
                      <small key={chip}>{chip}</small>
                    ))}
                  </div>
                </div>
                <strong>
                  {recommendation.score}
                  <small>match</small>
                </strong>
              </div>
            ))}
            </div>
          </section>
          <div className="halo-consultation-stack">
          <section className="panel tryon">
            <div className="panel-head">
              <div>
                <label>AI SEE-ON-ME PREVIEW</label>
                <h2>Preview hairstyle</h2>
              </div>
              <ImagePlus size={20} />
            </div>
            <p>
              Choose a provider, then generate a realistic hairstyle preview
              from the consultation photo.
            </p>
            <div className="tryon-controls">
              <select aria-label="Hairstyle to preview"
                value={selectedStyle}
                onChange={(event) => setSelectedStyle(event.target.value)}
              >
                {report.recommendations.map((recommendation) => (
                  <option key={recommendation.name}>
                    {recommendation.name}
                  </option>
                ))}
              </select>
              <button
                className="icon-button"
                title="Save this style"
                onClick={() => setFavorite(!favorite)}
              >
                <Heart size={17} fill={favorite ? "currentColor" : "none"} />
              </button>
            </div>
            <div
              className="provider-toggle"
              role="group"
              aria-label="Image generation provider"
            >
              <button
                type="button"
                className={imageProvider === "gemini" ? "soft" : "text-button"}
                onClick={() => setImageProvider("gemini")}
                disabled={generating}
              >
                Gemini
              </button>
              <button
                type="button"
                className={
                  imageProvider === "pollinations" ? "soft" : "text-button"
                }
                onClick={() => setImageProvider("pollinations")}
                disabled={generating}
              >
                Free AI
              </button>
            </div>
            {previewReady && (
              <div className="preview-result">
                <div>
                  <img
                    src={
                      consultation.beforeImage
                        ? `data:image/jpeg;base64,${consultation.beforeImage}`
                        : "/images/hair-before.svg"
                    }
                    alt="Current hair look"
                  />
                  <span>BEFORE</span>
                  <b>{consultation.guestName}</b>
                </div>
                <div>
                  <img src={previewImage} alt={selectedStyle} />
                  <span>
                    AFTER ·{" "}
                    {imageProvider === "pollinations" ? "FREE AI" : "GEMINI"}
                  </span>
                  <b>{selectedStyle}</b>
                </div>
              </div>
            )}
            <button
              className="soft wide"
              onClick={() => void generatePreview()}
              disabled={generating}
            >
              {generating
                ? "Generating preview..."
                : previewReady
                  ? "Generate again"
                  : "Generate hairstyle preview"}{" "}
              <Sparkles size={15} />
            </button>
            {previewError && (
              <small className="save-error">{previewError}</small>
            )}
          </section>
          <section className="panel halo-consultation-review">
            <h2 className="halo-consultation-title"><Sparkles size={15} /> Save consultation</h2>
            <strong>{selectedStyle}</strong>
            <p>{services.length ? services.join(" · ") : "No services selected"}</p>
            <button
              className="primary wide"
              onClick={() => void saveResult()}
              disabled={saving}
            >
              {saving
                ? "Saving your consultation..."
                : saved
                  ? "Consultation saved"
                  : "Save consultation & before/after"}{" "}
              <Check size={15} />
            </button>
            {saveError && <small className="save-error">{saveError}</small>}
          </section>
          </div>
        </div>
    </section>
  );
}
