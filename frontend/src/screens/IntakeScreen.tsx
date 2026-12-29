import { useState } from "react";
import {
  ArrowRight,
  Check,
  CircleHelp,
  Sparkles,
  UserRound,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { Dropdown } from "../components/Dropdown";
import type { Consultation } from "../types";

const phonePattern = /^\+?[0-9 ()-]{7,20}$/;

export function IntakeScreen({
  stylists,
  onBack,
  onStart,
}: {
  stylists: string[];
  onBack: () => void;
  onStart: (data: Partial<Consultation>) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [stylist, setStylist] = useState("");
  const [goal, setGoal] = useState("");
  const [length, setLength] = useState("");
  const [texture, setTexture] = useState("");
  const [touched, setTouched] = useState({ name: false, phone: false });
  const nameError =
    touched.name && name.trim().length < 2
      ? "Enter at least 2 characters."
      : "";
  const phoneError =
    touched.phone && phone.trim() && !phonePattern.test(phone.trim())
      ? "Enter a valid phone number."
      : "";
  const valid =
    Boolean(goal && length && texture && (!stylists.length || stylist)) &&
    name.trim().length >= 2 &&
    (!phone.trim() || phonePattern.test(phone.trim()));
  const start = () => {
    setTouched({ name: true, phone: true });
    if (valid)
      onStart({
        guestName: name.trim(),
        phone: phone.trim(),
        goal,
        length,
        texture,
        stylist,
      });
  };
  return (
    <section className="page intake">
      <ShellTitle
        eyebrow="Step 1 of 3"
        title="Consultation"
        copy="Record the guest’s styling goals and preferences before taking photos."
        back="Back to today"
        onBack={onBack}
      />
      <div className="halo-consultation-grid">
        <section className="panel form-panel">
          <div className="section-label">
            <span className="round-icon peach">
              <UserRound size={16} />
            </span>
            <div>
              <b>Guest details</b>
              <small>Enter the guest’s details and choose a stylist.</small>
            </div>
          </div>
          <div className={`field full${nameError ? " has-error" : ""}`}>
            <label htmlFor="halo-consultation-name">Guest name</label>
            <input
              id="halo-consultation-name"
              placeholder="e.g. Ananya Rao"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() =>
                setTouched((current) => ({ ...current, name: true }))
              }
              aria-invalid={Boolean(nameError)}
            />
            {nameError && <small className="field-error">{nameError}</small>}
          </div>
          <div className="form-two">
            <div className={`field${phoneError ? " has-error" : ""}`}>
              <label htmlFor="halo-consultation-phone">
                Phone number <span className="field-optional">optional</span>
              </label>
              <input
                id="halo-consultation-phone"
                placeholder="+91 98450 12345"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() =>
                  setTouched((current) => ({ ...current, phone: true }))
                }
                aria-invalid={Boolean(phoneError)}
              />
              {phoneError && (
                <small className="field-error">{phoneError}</small>
              )}
            </div>
            <div className="field">
              <label>Stylist</label>
              <Dropdown
                value={stylist}
                placeholder={stylists.length ? "Choose stylist" : "No stylists available"}
                options={stylists.map(
                  (item) => ({ value: item, label: item }),
                )}
                onChange={setStylist}
                ariaLabel="Preferred stylist"
              />
            </div>
          </div>
        </section>
        <section className="panel form-panel">
          <div className="section-label">
            <span className="round-icon butter">
              <Sparkles size={16} />
            </span>
            <div>
              <b>Hair goals</b>
              <small>
                Choose the closest match.
              </small>
            </div>
          </div>
          <div className="choice-grid">
            {[
              "A cut that feels like me",
              "A colour that grows out softly",
              "More volume, less effort",
              "A complete change",
            ].map((x) => (
              <button
                type="button"
                aria-pressed={goal === x}
                className={goal === x ? "choice selected" : "choice"}
                onClick={() => setGoal(x)}
                key={x}
              >
                {x}
              </button>
            ))}
          </div>
        </section>
        <section className="panel form-panel">
          <h2 className="halo-consultation-title">Hair preferences</h2>
          <div className="option-cols">
            <div>
              <label className="sub-label">Preferred length</label>
              <div className="chips">
                {["Chin length", "Shoulder length", "Long"].map((x) => (
                  <button
                    type="button"
                    aria-pressed={length === x}
                className={length === x ? "chip selected" : "chip"}
                    onClick={() => setLength(x)}
                    key={x}
                  >
                    {x}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="sub-label">Hair texture</label>
              <div className="chips">
                {["Straight", "Wavy", "Curly", "Coily"].map((x) => (
                  <button
                    type="button"
                    aria-pressed={texture === x}
                className={texture === x ? "chip selected" : "chip"}
                    onClick={() => setTexture(x)}
                    key={x}
                  >
                    {x}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
          <section className="panel halo-consultation-advice">
            <h2 className="halo-consultation-title"><Check size={16} /> Scan guidance</h2>
            <p>
              The scan helps you talk about shape, texture and visible
              condition. It does not assess health, prescribe treatments, or
              replace your expertise.
            </p>
            <div className="notice">
              <CircleHelp size={16} />
              Always use your professional judgement and the guest’s own account
              of their hair history.
            </div>
          </section>
          <section className="panel checklist">
            <h2 className="halo-consultation-title">Reference photo checklist</h2>
            {[
              "Hair is dry and free of heavy styling product",
              "Guest is comfortable with their likeness being captured",
              "Natural light is facing the guest",
            ].map((x, i) => (
              <p key={x}>
                <span>{i + 1}</span>
                {x}
              </p>
            ))}
          </section>
          <section className="panel halo-consultation-review">
            <h2 className="halo-consultation-title">Consultation summary</h2>
            <strong>{name.trim() || "Guest name required"}</strong>
            <p>{goal || "Choose a hair goal"}</p>
            <p>{length || "Select length"} · {texture || "Select texture"}</p>
            <p>Stylist · {stylist || "Not selected"}</p>
          <button className="primary wide" disabled={!valid} onClick={start}>
            Continue to guided scan <ArrowRight size={17} />
          </button>
          </section>
      </div>
    </section>
  );
}
