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
  onBack,
  onStart,
}: {
  onBack: () => void;
  onStart: (data: Partial<Consultation>) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [stylist, setStylist] = useState("Meera Nair");
  const [goal, setGoal] = useState("A cut that feels like me");
  const [length, setLength] = useState("Shoulder length");
  const [texture, setTexture] = useState("Wavy");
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
    <section className="page intake premium-screen premium-consultation-screen">
      <ShellTitle
        eyebrow="Step 1 of 3"
        title="New consultation"
        copy="Start with what you hear. Halo uses this context to make the scan feel more like a second opinion than a verdict."
        back="Back to today"
        onBack={onBack}
      />
      <div className="intake-grid">
        <section className="panel form-panel">
          <div className="section-label">
            <span className="round-icon peach">
              <UserRound size={16} />
            </span>
            <div>
              <b>Guest details</b>
              <small>The basics, not a biography.</small>
            </div>
          </div>
          <div className={`field full${nameError ? " has-error" : ""}`}>
            <label>Guest name</label>
            <input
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
              <label>
                Phone number <span className="field-optional">optional</span>
              </label>
              <input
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
                options={["Meera Nair", "Arjun S.", "Nidhi Rao"].map(
                  (item) => ({ value: item, label: item }),
                )}
                onChange={setStylist}
                ariaLabel="Preferred stylist"
              />
            </div>
          </div>
          <hr />
          <div className="section-label">
            <span className="round-icon butter">
              <Sparkles size={16} />
            </span>
            <div>
              <b>The styling conversation</b>
              <small>
                Choose what is closest; your notes can add the nuance.
              </small>
            </div>
          </div>
          <label className="sub-label">What would feel like a win?</label>
          <div className="choice-grid">
            {[
              "A cut that feels like me",
              "A colour that grows out softly",
              "More volume, less effort",
              "A complete change",
            ].map((x) => (
              <button
                type="button"
                className={goal === x ? "choice selected" : "choice"}
                onClick={() => setGoal(x)}
                key={x}
              >
                {x}
              </button>
            ))}
          </div>
          <div className="option-cols">
            <div>
              <label className="sub-label">Preferred length</label>
              <div className="chips">
                {["Chin length", "Shoulder length", "Long"].map((x) => (
                  <button
                    type="button"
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
        <aside>
          <section className="panel promise">
            <label>
              <Check size={15} /> A CLEAR PROMISE
            </label>
            <h2>Visual estimate, not a diagnosis.</h2>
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
            <label>BEFORE WE SCAN</label>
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
          <button className="primary wide" disabled={!valid} onClick={start}>
            Continue to guided scan <ArrowRight size={17} />
          </button>
        </aside>
      </div>
    </section>
  );
}
