import { useEffect, useReducer, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Circle,
  FileSpreadsheet,
  FileText,
  Loader2,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  Truck,
  Upload,
  Wallet,
} from "lucide-react";
import { Block, Register, Section, sections } from "../../../halo-register";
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

const SECTION_META: Record<Section, { icon: typeof Sparkles; hint: string }> = {
  Start: { icon: Sparkles, hint: "Setup checklist & billing defaults" },
  "New bill": { icon: ShoppingBag, hint: "Walk-in point of sale" },
  Invoices: { icon: Receipt, hint: "Balances, receipts & credit notes" },
  Stock: { icon: Package, hint: "Inventory levels & restocking" },
  Suppliers: { icon: Truck, hint: "Vendor contacts & deliveries" },
  Expenses: { icon: Wallet, hint: "Daily operating costs" },
  Report: { icon: BarChart3, hint: "Period totals & activity ledger" },
  Import: { icon: FileSpreadsheet, hint: "Bulk CSV/XLSX & local contacts" },
};

function renderBlockFields(b: Block, r: Register, columnsClass = "reg-fields") {
  if (!b.fields?.length) return null;
  return (
    <div className={columnsClass}>
      {b.fields.map(([key, label, numeric]) => (
        <label key={key} className="reg-field">
          <span>{label}</span>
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
  );
}

function renderBlockActions(b: Block, r: Register, primaryFirst = false) {
  if (!b.actions?.length) return null;
  return (
    <div className="reg-actions">
      {b.actions.map(([label, run, active], index) => {
        const isPrimary =
          primaryFirst && index === 0 && active === undefined;
        const isPrint = /print|pdf/i.test(label);
        const isDanger = /void|remove|delete|refund/i.test(label);
        return (
          <button
            key={`${label}-${index}`}
            type="button"
            disabled={r.busy}
            aria-pressed={active}
            className={[
              "reg-btn",
              active ? "is-active" : "",
              isPrimary ? "is-primary" : "",
              isDanger ? "is-danger" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onClick={run}
          >
            {isPrint ? <Printer size={15} /> : null}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function RegisterScreen({
  setup,
}: {
  setup: (target: "salon" | "prices" | "team-access") => void;
}) {
  const [, render] = useReducer((n: number) => n + 1, 0);
  const [r] = useState(
    () => new Register({ request, file, print, setup }, render),
  );
  useEffect(() => {
    void r.refresh();
  }, [r]);

  const blocks = r.blocks();
  const data = r.data;
  const openCount = data?.open?.length || 0;
  const lowStockCount =
    data?.stock?.filter((item) => item.units <= item.threshold).length || 0;
  const activeServicesCount =
    data?.services?.filter((s) => s.active !== false).length || 0;
  const activeSectionHint = SECTION_META[r.section].hint;

  const isErrorMessage =
    !!r.message &&
    !/^(Saved|Imported)/i.test(r.message);

  return (
    <section className="business-page register-page reg-shell">
      {/* Header */}
      <header className="reg-header">
        <div className="reg-header-main">
          <div className="reg-kicker">
            <Store size={13} />
            <span>{data?.name || "Salon Workspace"}</span>
          </div>
          <h1>Salon register</h1>
          <p className="reg-subtitle">{activeSectionHint}</p>
        </div>

        {data ? (
          <div className="reg-header-stats">
            <div className="reg-mini-stat">
              <span>Services</span>
              <strong>{activeServicesCount}</strong>
            </div>
            <div className="reg-mini-stat">
              <span>Open bills</span>
              <strong>{openCount}</strong>
            </div>
            <div
              className={[
                "reg-mini-stat",
                lowStockCount > 0 ? "is-warn" : "",
              ].join(" ")}
            >
              <span>Low stock</span>
              <strong>{lowStockCount}</strong>
            </div>
          </div>
        ) : null}
      </header>

      {/* Segmented Icon Tab Navigation */}
      <nav className="reg-tabs" aria-label="Salon register sections">
        {sections.map((s) => {
          const Icon = SECTION_META[s].icon;
          const selected = r.section === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={selected}
              disabled={r.busy || !!r.pending}
              className={selected ? "reg-tab is-active" : "reg-tab"}
              onClick={() => r.go(s)}
            >
              <Icon size={15} strokeWidth={selected ? 2.2 : 1.8} />
              <span>{s}</span>
            </button>
          );
        })}
      </nav>

      {/* Status Banner */}
      {(r.busy || r.message) && (
        <div
          role="status"
          className={[
            "reg-status",
            r.busy ? "is-loading" : isErrorMessage ? "is-error" : "is-success",
          ].join(" ")}
        >
          {r.busy ? (
            <Loader2 size={16} className="reg-spin" />
          ) : isErrorMessage ? (
            <AlertCircle size={16} />
          ) : (
            <CheckCircle2 size={16} />
          )}
          <span>{r.busy ? "Working…" : r.message}</span>
        </div>
      )}

      {/* Pending Confirmation View */}
      {r.pending ? (
        <article className="reg-card reg-confirm-card">
          <div className="reg-confirm-icon">
            <CheckCircle2 size={24} />
          </div>
          <h2>{r.pending.title}</h2>
          <p className="reg-muted">
            Review this action carefully. Confirming will immediately update your salon register.
          </p>
          <div className="reg-actions reg-confirm-actions">
            <button
              type="button"
              className="reg-btn is-primary"
              disabled={r.busy}
              onClick={r.commit}
            >
              Confirm & save
            </button>
            <button
              type="button"
              className="reg-btn"
              disabled={r.busy}
              onClick={r.cancel}
            >
              Cancel
            </button>
          </div>
        </article>
      ) : !r.data && !r.busy ? (
        <article className="reg-card reg-empty">
          <FileText size={28} />
          <h2>Unable to load register</h2>
          <p className="reg-muted">Refresh to fetch the latest salon billing data.</p>
          <button type="button" className="reg-btn is-primary" onClick={r.refresh}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </article>
      ) : r.section === "Start" ? (
        <StartView blocks={blocks} r={r} />
      ) : r.section === "New bill" ? (
        <NewBillView blocks={blocks} r={r} />
      ) : r.section === "Report" ? (
        <ReportView blocks={blocks} r={r} />
      ) : r.section === "Import" ? (
        <ImportView blocks={blocks} r={r} />
      ) : (
        <StandardGridView blocks={blocks} r={r} />
      )}
    </section>
  );
}

function StartView({ blocks, r }: { blocks: Block[]; r: Register }) {
  const [heroBlock, checklistBlock, settingsBlock] = blocks;
  const checklistMetrics = checklistBlock?.metrics || [];
  const doneCount = checklistMetrics.filter(([, status]) => status === "Ready").length;
  const totalCount = checklistMetrics.length || 5;
  const percent = Math.round((doneCount / totalCount) * 100);

  return (
    <div className="reg-start">
      {heroBlock ? (
        <div className="reg-hero">
          <div className="reg-hero-top">
            <div>
              <span className="reg-hero-eyebrow">REGISTER ONBOARDING</span>
              <h2>{heroBlock.title}</h2>
              {heroBlock.text ? <p>{heroBlock.text}</p> : null}
            </div>
            <div className="reg-hero-pct">
              <strong>{percent}%</strong>
              <span>complete</span>
            </div>
          </div>
          <div className="reg-progress-track" aria-hidden="true">
            <div
              className="reg-progress-fill"
              style={{ width: `${Math.max(percent, 8)}%` }}
            />
          </div>
          {heroBlock.actions?.length ? (
            <div className="reg-hero-actions">
              {heroBlock.actions.map(([label, run], idx) => (
                <button
                  key={idx}
                  type="button"
                  className="reg-hero-btn"
                  disabled={r.busy}
                  onClick={run}
                >
                  <span>{label}</span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="reg-two-col">
        {checklistBlock ? (
          <article className="reg-card">
            <div className="reg-card-head">
              <div>
                <span className="reg-card-eyebrow">READINESS CHECKLIST</span>
                <h2>{checklistBlock.title}</h2>
              </div>
              <span className="reg-count-pill">
                {doneCount}/{totalCount}
              </span>
            </div>
            {checklistBlock.text ? (
              <p className="reg-muted">{checklistBlock.text}</p>
            ) : null}
            <ul className="reg-checklist">
              {checklistMetrics.map(([label, status]) => {
                const ready = status === "Ready";
                return (
                  <li key={label} className={ready ? "is-ready" : "is-todo"}>
                    <span className="reg-check-left">
                      {ready ? (
                        <CheckCircle2 size={17} />
                      ) : (
                        <Circle size={17} />
                      )}
                      <span>{label}</span>
                    </span>
                    <span className={ready ? "reg-pill is-ready" : "reg-pill is-todo"}>
                      {status}
                    </span>
                  </li>
                );
              })}
            </ul>
            {renderBlockActions(checklistBlock, r)}
          </article>
        ) : null}

        {settingsBlock ? (
          <article className="reg-card">
            <div className="reg-card-head">
              <div>
                <span className="reg-card-eyebrow">TAX & BILLING DEFAULTS</span>
                <h2>{settingsBlock.title}</h2>
              </div>
            </div>
            {settingsBlock.text ? (
              <p className="reg-muted">{settingsBlock.text}</p>
            ) : null}
            {renderBlockFields(settingsBlock, r, "reg-fields is-two-col")}
            {renderBlockActions(settingsBlock, r, true)}
          </article>
        ) : null}
      </div>
    </div>
  );
}

function NewBillView({ blocks, r }: { blocks: Block[]; r: Register }) {
  if (blocks.length === 1 && blocks[0].title === "Set up billing first") {
    return (
      <article className="reg-card reg-empty">
        <Receipt size={28} />
        <h2>{blocks[0].title}</h2>
        <p className="reg-muted">
          Complete your invoice settings once before issuing walk-in bills.
        </p>
        {renderBlockActions(blocks[0], r, true)}
      </article>
    );
  }

  const catalogBlock = blocks[0];
  const rightBlocks = blocks.slice(1);

  return (
    <div className={rightBlocks.length ? "reg-pos-grid" : "reg-single-col"}>
      {catalogBlock ? (
        <article className="reg-card">
          <div className="reg-card-head">
            <div>
              <span className="reg-card-eyebrow">CATALOG</span>
              <h2>{catalogBlock.title}</h2>
            </div>
            <span className="reg-count-pill">
              {catalogBlock.actions?.length || 0} items
            </span>
          </div>
          {catalogBlock.text ? (
            <p className="reg-muted">{catalogBlock.text}</p>
          ) : null}
          {renderBlockFields(catalogBlock, r)}
          <div className="reg-catalog-list">
            {catalogBlock.actions?.length ? (
              catalogBlock.actions.map(([label, run], idx) => (
                <button
                  key={`${label}-${idx}`}
                  type="button"
                  disabled={r.busy}
                  className="reg-catalog-item"
                  onClick={run}
                >
                  <span className="reg-catalog-label">{label}</span>
                  <span className="reg-catalog-add">
                    <Plus size={14} />
                  </span>
                </button>
              ))
            ) : (
              <p className="reg-muted">No matching items found.</p>
            )}
          </div>
        </article>
      ) : null}

      {rightBlocks.length ? (
        <div className="reg-pos-sidebar">
          {rightBlocks.map((b, i) => (
            <article
              key={`${b.title}-${i}`}
              className={
                b.title === "Collect payment"
                  ? "reg-card reg-checkout-card"
                  : "reg-card"
              }
            >
              <h2>{b.title}</h2>
              {b.metrics?.length ? (
                <div className="reg-summary-rows">
                  {b.metrics.map(([name, value]) => (
                    <div
                      className={[
                        "reg-summary-row",
                        name === "Total" ? "is-total" : "",
                      ].join(" ")}
                      key={name}
                    >
                      <span>{name}</span>
                      <b>{value}</b>
                    </div>
                  ))}
                </div>
              ) : null}
              {renderBlockFields(b, r, "reg-fields is-two-col")}
              {renderBlockActions(b, r, b.title === "Collect payment")}
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ReportView({ blocks, r }: { blocks: Block[]; r: Register }) {
  const [periodBlock, summaryBlock, ...entries] = blocks;

  return (
    <div className="reg-stack">
      {periodBlock ? (
        <article className="reg-card reg-toolbar-card">
          <div className="reg-toolbar-head">
            <h2>{periodBlock.title}</h2>
            {renderBlockFields(periodBlock, r, "reg-fields is-inline")}
            {renderBlockActions(periodBlock, r, true)}
          </div>
        </article>
      ) : null}

      {summaryBlock ? (
        <article className="reg-card">
          <div className="reg-card-head">
            <div>
              <span className="reg-card-eyebrow">PERIOD SUMMARY</span>
              <h2>{summaryBlock.title}</h2>
            </div>
            {renderBlockActions(summaryBlock, r)}
          </div>
          {summaryBlock.metrics?.length ? (
            <div className="reg-kpi-grid">
              {summaryBlock.metrics.map(([name, value]) => (
                <div
                  key={name}
                  className={[
                    "reg-kpi-tile",
                    /profit/i.test(name) ? "is-featured" : "",
                  ].join(" ")}
                >
                  <span>{name}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          ) : null}
          {summaryBlock.text ? (
            <p className="reg-muted reg-footnote">{summaryBlock.text}</p>
          ) : null}
        </article>
      ) : null}

      {entries.length ? (
        <article className="reg-card">
          <div className="reg-card-head">
            <div>
              <span className="reg-card-eyebrow">ACTIVITY LEDGER</span>
              <h2>Entries in period</h2>
            </div>
            <span className="reg-count-pill">{entries.length}</span>
          </div>
          <div className="reg-ledger">
            {entries.map((entry, idx) => (
              <div className="reg-ledger-row" key={`${entry.title}-${idx}`}>
                <strong>{entry.title}</strong>
                {entry.text ? <span>{entry.text}</span> : null}
              </div>
            ))}
          </div>
        </article>
      ) : null}
    </div>
  );
}

function ImportView({ blocks, r }: { blocks: Block[]; r: Register }) {
  const importBlocks = blocks.filter((b) => b.title.startsWith("Import "));
  const directoryHeader = blocks.find((b) => b.title === "Local customer directory");
  const contacts = blocks.filter(
    (b) => !b.title.startsWith("Import ") && b.title !== "Local customer directory",
  );

  return (
    <div className="reg-stack">
      <div className="reg-two-col">
        {importBlocks.map((b) => (
          <article className="reg-card reg-dropzone" key={b.title}>
            <div className="reg-dropzone-icon">
              <Upload size={22} />
            </div>
            <h2>{b.title}</h2>
            {b.text ? (
              <p className="reg-muted" style={{ whiteSpace: "pre-line" }}>
                {b.text}
              </p>
            ) : null}
            {renderBlockActions(b, r, true)}
          </article>
        ))}
      </div>

      {directoryHeader ? (
        <article className="reg-card">
          <div className="reg-card-head">
            <div>
              <span className="reg-card-eyebrow">IMPORTED CONTACTS</span>
              <h2>{directoryHeader.title}</h2>
            </div>
            <span className="reg-count-pill">{contacts.length}</span>
          </div>
          {directoryHeader.text ? (
            <p className="reg-muted">{directoryHeader.text}</p>
          ) : null}
          {renderBlockFields(directoryHeader, r)}

          {contacts.length ? (
            <div className="reg-card-grid">
              {contacts.map((c, idx) => (
                <div className="reg-subcard" key={`${c.title}-${idx}`}>
                  <div>
                    <strong>{c.title}</strong>
                    {c.text ? <p className="reg-muted">{c.text}</p> : null}
                  </div>
                  {renderBlockActions(c, r)}
                </div>
              ))}
            </div>
          ) : (
            <p className="reg-muted">No matching contacts imported yet.</p>
          )}
        </article>
      ) : null}
    </div>
  );
}

function StandardGridView({ blocks, r }: { blocks: Block[]; r: Register }) {
  const formBlocks = blocks.filter((b) => b.fields?.length || b.title === "Unpaid balances · all dates");
  const itemBlocks = blocks.filter((b) => !formBlocks.includes(b));

  return (
    <div className="reg-stack">
      <div className={formBlocks.length > 1 ? "reg-two-col" : "reg-single-col"}>
        {formBlocks.map((b, i) => (
          <article key={`${b.title}-${i}`} className="reg-card">
            <div className="reg-card-head">
              <h2>{b.title}</h2>
              {b.title === "Unpaid balances · all dates" ? (
                <span className="reg-count-pill">{b.actions?.length || 0}</span>
              ) : null}
            </div>
            {b.text ? <p className="reg-muted">{b.text}</p> : null}
            {renderBlockFields(b, r, b.title === "Reporting dates" ? "reg-fields is-inline" : "reg-fields is-two-col")}
            {b.title === "Unpaid balances · all dates" && !b.actions?.length ? (
              <p className="reg-muted">All invoices are settled.</p>
            ) : (
              renderBlockActions(b, r, b.title !== "Unpaid balances · all dates")
            )}
          </article>
        ))}
      </div>

      {itemBlocks.length ? (
        <div className="reg-card-grid is-wide">
          {itemBlocks.map((b, i) => {
            const isLowStock = /low stock/i.test(b.title);
            const isVoid = /· Void$/i.test(b.title);
            const isCredited = /· Credited$/i.test(b.title);
            return (
              <article
                key={`${b.title}-${i}`}
                className={[
                  "reg-card reg-item-card",
                  isLowStock ? "is-low-stock" : "",
                ].join(" ")}
              >
                <div className="reg-card-head">
                  <h3>{b.title}</h3>
                  {isLowStock ? (
                    <span className="reg-pill is-warn">Low stock</span>
                  ) : isVoid ? (
                    <span className="reg-pill is-danger">Void</span>
                  ) : isCredited ? (
                    <span className="reg-pill is-todo">Credited</span>
                  ) : null}
                </div>
                {b.text ? <p className="reg-muted">{b.text}</p> : null}
                {renderBlockActions(b, r)}
              </article>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
