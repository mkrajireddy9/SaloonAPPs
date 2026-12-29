import { useEffect, useReducer, useState } from "react";
import { Register, sections } from "../../../halo-register";
import { request } from "../api";
function file() {
  return new Promise<string>((resolve, reject) => {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".csv,.xlsx";
    picker.oncancel = () => resolve("");
    picker.onchange = () => {
      const f = picker.files?.[0];
      if (!f) return resolve("");
      if (f.size > 1048576)
        return reject(new Error("Choose a file up to 1 MB."));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read this file"));
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.readAsDataURL(f);
    };
    picker.click();
  });
}
async function print(html: string) {
  const win = window.open("", "_blank");
  if (!win) throw new Error("Allow pop-ups to print.");
  win.opener = null;
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}
export function RegisterScreen({setup}:{setup:(target:"salon"|"prices"|"team-access")=>void}) {
  const [, render] = useReducer((n: number) => n + 1, 0);
  const [r] = useState(() => new Register({ request, file, print, setup }, render));
  useEffect(() => {
    void r.refresh();
  }, [r]);
  return (
    <section className="business-page register-page">
      <div className="register-heading"><h1>Salon register</h1>
      <div className="register-buttons">
        {sections.map((s) => (
          <button
            key={s}
            aria-pressed={r.section === s}
            disabled={r.busy || !!r.pending}
            onClick={() => r.go(s)}
          >
            {s}
          </button>
        ))}
      </div></div>
      <div role="status">{r.busy ? "Working…" : r.message}</div>
      {r.pending ? (
        <article>
          <h2>{r.pending.title}</h2>
          <div className="register-buttons">
            <button disabled={r.busy} onClick={r.commit}>
              Confirm
            </button>
            <button disabled={r.busy} onClick={r.cancel}>
              Back
            </button>
          </div>
        </article>
      ) : (
        <>
          {!r.data && !r.busy && <button onClick={r.refresh}>Refresh</button>}
          {r.blocks().map((b, i) => (
            <article key={r.section + i}>
              <h2>{b.title}</h2>
              {b.text && <p style={{ whiteSpace: "pre-line" }}>{b.text}</p>}
              {b.metrics?.map(([name, value]) => (
                <div className="register-total" key={name}>
                  <span>{name}</span>
                  <b>{value}</b>
                </div>
              ))}
              <div className="business-grid">
                {b.fields?.map(([key, label, numeric]) => (
                  <label key={key}>
                    {label}
                    <input
                      disabled={r.busy}
                      placeholder={label}
                      value={r.form[key] || ""}
                      inputMode={numeric ? "decimal" : "text"}
                      onChange={(e) => r.set(key, e.target.value)}
                    />
                  </label>
                ))}
              </div>
              <div className="register-buttons">
                {b.actions?.map(([label, run, active], index) => (
                  <button
                    key={index}
                    disabled={r.busy}
                    aria-pressed={active}
                    onClick={run}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
