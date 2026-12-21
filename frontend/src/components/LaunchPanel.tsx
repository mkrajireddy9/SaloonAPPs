import { useReducer, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Launch } from "../../../halo-launch";
import { request, clearAuthSession } from "../api";
import { target } from "../target";
import { CircleHelp } from "lucide-react";
export function LaunchPanel() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [, render] = useReducer((n) => n + 1, 0);
  const [model] = useState(
    () =>
      new Launch(
        target.role,
        {
          api: request,
          logout: () => {
            clearAuthSession();
            location.assign("/");
          },
          download: async (data) => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(
              new Blob([data], { type: "application/json" }),
            );
            a.download = "halo-export-" + Date.now() + ".json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
          },
        },
        render,
      ),
  );
  return (
    <>
      <button
        type="button"
        aria-label="Help, plans and devices"
        className="settings-trigger"
        title="Help, plans and devices"
        onClick={() => {
          dialog.current?.showModal();
          void model.open("Help");
        }}
      >
        <CircleHelp size={18} />
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          style={{
            width: "min(600px,94vw)",
            maxHeight: "87dvh",
            padding: 20,
            border: 0,
            borderRadius: 20,
            background: "#f5f5ef",
            color: "#20352d",
            margin: "auto",
          }}
          className="halo-help"
        >
          <style>{`.halo-help::backdrop{background:#14252399}.halo-help button{border:0;border-radius:12px;background:#183c31;color:white;padding:11px 15px;margin:4px;cursor:pointer}.halo-help button[aria-pressed=true]{background:#906222}.halo-help article{background:white;padding:16px;border-radius:14px;margin:12px 0;overflow-wrap:anywhere}.halo-help p{line-height:1.6;margin:10px 0;white-space:pre-line}.halo-help input{display:block;color:#183c31;background:#fff;width:100%;border:1px solid #b3c2be;border-radius:8px;padding:12px;margin:6px 0}`}</style>
          <button
            style={{ float: "right" }}
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
          <h2>Account & support</h2>
          {model.tabs.map((t) => (
            <button
              key={t}
              disabled={model.busy}
              aria-pressed={model.tab === t}
              onClick={() => void model.open(t)}
            >
              {t}
            </button>
          ))}
          <p role="status">{model.busy ? "Working…" : model.message}</p>
          {model.blocks().map((item, i) => (
            <article key={i}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
              {item.fields?.map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input
                    value={model.fields[k] || ""}
                    onChange={(e) => model.set(k, e.target.value)}
                  />
                </label>
              ))}
              {item.actions?.map(([name, go, selected]) => (
                <button
                  key={name}
                  disabled={model.busy}
                  aria-pressed={selected}
                  onClick={go}
                >
                  {name}
                </button>
              ))}
            </article>
          ))}
        </dialog>,
        document.body,
      )}
    </>
  );
}
