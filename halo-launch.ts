import type { Block } from "./halo-register";
export const policy =
  "Cancel a requested or confirmed visit before its start time in Appointments. For a late change, contact the salon. For cancelled prepaid visits, send your invoice number to Support. The salon reviews the request and confirms the refund to the original payment method. Bank processing times vary.";
type IO = {
  api: (path: string, init?: RequestInit) => Promise<any>;
  logout: () => void;
  download: (data: string) => Promise<void>;
};
type Case = {
  id: string;
  subject: string;
  sender: string;
  message: string;
  reply?: string;
};
type Device = { id: string; device: string; current: boolean; seen: string };
type Studio = {
  id: string;
  name: string;
  plan: string;
  active: boolean;
  tenantCode: string;
  branches: number;
  staff: number;
  coveredUntil?: string;
};
const flags = ["memberships", "reports", "whatsapp", "branding", "ai"] as const;
type Tier = {
  name: string;
  monthly: number;
  annual: number;
  limits?: Record<string, boolean | number>;
};
export function benefits(plan: Tier) {
  const l = plan.limits;
  return l
    ? [
        l.branches + " branches",
        l.staff + " staff",
        ...flags
          .filter((k) => l[k])
          .map(
            (k) =>
              ({
                ai: "AI",
                whatsapp: "WhatsApp",
                reports: "Advanced reports",
                memberships: "Memberships",
                branding: "Custom branding",
              })[k],
          ),
      ].join(" · ")
    : "Contact support for plan limits";
}
export class Launch {
  busy = false;
  message = "";
  fields: Record<string, string> = {};
  devices: Device[] = [];
  cases: Case[] = [];
  salons: Studio[] = [];
  plans: Tier[] = [];
  changes: {
    id: string;
    name: string;
    plan: string;
    cycle: string;
    amount: number;
  }[] = [];
  tab = "Help";
  pending?: { title: string; go: () => Promise<void> };
  constructor(
    private role: string,
    private io: IO,
    private update: () => void,
  ) {}
  async archive(id: string, files = false) {
    const data = await this.io.api("/launch/export/" + id);
    if (files) {
      let size = 0,
        part = 0,
        media: unknown[] = [];
      const flush = async () => {
        if (media.length)
          await this.io.download(
            JSON.stringify({ salon: id, part: ++part, media }),
          );
        size = 0;
        media = [];
      };
      for (const file of data.media) {
        if (size + file.size > 8000000) await flush();
        const { content } = await this.io.api(
          "/launch/media/" + id + "/" + file.id,
        );
        media.push({ ...file, content });
        size += file.size;
      }
      await flush();
      this.message = part ? "Media export prepared." : "No salon media.";
    } else {
      await this.io.download(JSON.stringify(data, null, 2));
      this.message = "Records export prepared.";
    }
  }
  get platform() {
    return this.role === "platform_admin";
  }
  get tabs() {
    return [
      "Help",
      "Devices",
      ...(this.role === "user" ? [] : ["Plans", "Salon data"]),
    ];
  }
  async run(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.message = "";
    this.update();
    try {
      await fn();
    } catch (e) {
      this.message = e instanceof Error ? e.message : "Please try again.";
    } finally {
      this.busy = false;
      this.update();
    }
  }
  load = async () => {
    if (this.tab === "Help") this.cases = await this.io.api("/launch/cases");
    else if (this.tab === "Devices")
      this.devices = await this.io.api("/auth/devices");
    else {
      const d = await this.io.api("/subscriptions");
      this.salons = d.salons;
      this.plans = d.plans;
      this.changes = d.changes || [];
    }
  };
  open = (tab: string) =>
    this.run(async () => {
      this.tab = tab;
      this.fields = {};
      this.pending = undefined;
      await this.load();
    });
  set = (name: string, value: string) => {
    this.fields[name] = value;
    this.update();
  };
  ask = (title: string, path: string, body: object = {}) => {
    this.pending = {
      title,
      go: async () => {
        const result = await this.io.api(path, {
          method: "POST",
          body: JSON.stringify(body),
        });
        this.pending = undefined;
        this.fields = {};
        if (path === "/auth/logout-all") {
          this.io.logout();
          return;
        }
        this.message =
          result.delivered === false
            ? "Reply saved. Email failed, please contact the sender directly."
            : "Saved.";
        await this.load();
      },
    };
    this.update();
  };
  blocks(): Block[] {
    const f = this.fields;
    if (this.pending) {
      const p = this.pending;
      return [
        {
          title: p.title,
          actions: [
            ["Confirm", () => this.run(p.go)],
            [
              "Back",
              () => {
                this.pending = undefined;
                this.update();
              },
            ],
          ],
        },
      ];
    }
    const blocks: Block[] = [];
    if (this.tab === "Devices") {
      blocks.push({
        title: "Signed-in devices",
        text: "Times show the last sign-in or session refresh.",
        actions: [
          [
            "Sign out everywhere",
            () =>
              this.ask(
                "End all sessions including this one?",
                "/auth/logout-all",
              ),
          ],
        ],
      });
      for (const d of this.devices)
        blocks.push({
          title: d.current ? "This device" : "Other session",
          text: d.device + " · " + new Date(d.seen).toLocaleString(),
          actions: d.current
            ? []
            : [
                [
                  "Revoke access",
                  () =>
                    this.ask(
                      "Sign out this device?",
                      "/auth/devices/" + d.id + "/revoke",
                    ),
                ],
              ],
        });
    } else if (this.tab === "Help") {
      blocks.push({ title: "Cancellations & refunds", text: policy });
      if (!this.platform)
        blocks.push({
          title: "Contact support",
          text:
            this.role === "admin"
              ? "Start with Salon register → Start. Use My subscription for renewal. Include your salon name when reporting an issue."
              : "Tell us which salon and visit you need help with. Never share login codes or card details.",
          fields: [["note", "Your message"]],
          actions: [
            [
              "Send request",
              () =>
                this.ask("Send to Halo support?", "/launch/help", {
                  message: f.note,
                }),
            ],
          ],
        });
      for (const t of this.cases)
        blocks.push({
          title: t.subject + " · " + (t.reply ? "Answered" : "Open"),
          text:
            (this.platform ? t.sender + " · " : "") +
            t.message +
            (t.reply ? " · Reply — " + t.reply : ""),
          fields: this.platform ? [[t.id, "Reply"]] : [],
          actions: this.platform
            ? [
                [
                  "Send reply",
                  () =>
                    this.ask(
                      "Send this reply to " + t.sender + "?",
                      "/launch/reply/" + t.id,
                      { message: f[t.id] },
                    ),
                ],
              ]
            : [],
        });
    } else if (this.tab === "Salon data") {
      blocks.push({
        title: "Salon records",
        text: "JSON includes private customer records and media metadata. Store securely. Offboarding suspends access and preserves history.",
      });
      for (const s of this.salons)
        blocks.push({
          title: s.name,
          text: s.tenantCode + " · " + (s.active ? "Active" : "Inactive"),
          fields:
            this.platform && s.active
              ? [[s.id, "Enter salon code to offboard"]]
              : [],
          actions: [
            ["Export records", () => this.run(() => this.archive(s.id))],
            [
              "Export media in parts",
              () => this.run(() => this.archive(s.id, true)),
            ],
            ...(this.platform && s.active
              ? [
                  [
                    "Offboard salon",
                    () =>
                      this.ask(
                        "Disable " + s.name + " and revoke all staff access?",
                        "/launch/offboard/" + s.id,
                        { message: f[s.id] },
                      ),
                  ] as [string, () => void],
                ]
              : []),
          ],
        });
    } else {
      const salon = this.salons[0];
      blocks.push({
        title: this.platform
          ? "Plan limits"
          : salon?.plan || "Choose a subscription",
        text: this.platform
          ? "Changes apply to all subscribers on that plan."
          : salon?.branches +
            " branches · " +
            salon?.staff +
            " staff. Changes start at the next uncovered term. Stop automatic renewal before switching and authorize the new plan in My subscription. For manual billing request a change below.",
      });
      for (const change of this.changes) {
        const path = "/subscriptions/change/" + change.id;
        const summary =
          change.name +
          " · " +
          change.plan +
          " · ₹" +
          change.amount +
          " " +
          change.cycle;
        blocks.push({
          title: "Requested change",
          text: summary,
          fields: this.platform
            ? [[change.id, "Received payment reference"]]
            : [],
          actions: [
            ...(this.platform
              ? [
                  [
                    "Activate next term",
                    () =>
                      this.ask(
                        "Confirm payment received for " + summary + "?",
                        path + "/activate",
                        { reference: f[change.id] },
                      ),
                  ] as [string, () => void],
                ]
              : []),
            [
              "Withdraw request",
              () => this.ask("Withdraw " + summary + "?", path + "/withdraw"),
            ],
          ],
        });
      }
      for (const p of this.plans) {
        const editing = f.plan === p.name;
        const b: Block = {
          title: p.name + " · ₹" + p.monthly + "/mo · ₹" + p.annual + "/yr",
          text: benefits(p),
          actions: [],
        };
        if (this.platform) {
          b.actions!.push([
            "Edit limits",
            () => {
              this.fields = {
                plan: p.name,
                branches: String(p.limits?.branches || 1),
                staff: String(p.limits?.staff || 3),
              };
              for (const k of flags)
                this.fields[k] = p.limits?.[k] ? "yes" : "no";
              this.update();
            },
          ]);
          if (editing) {
            b.fields = [
              ["branches", "Maximum branches", true],
              ["staff", "Maximum staff accounts", true],
            ];
            const config: Record<string, unknown> = {
              plan: p.name,
              branches: Number(f.branches),
              staff: Number(f.staff),
            };
            for (const k of flags) {
              config[k] = f[k] === "yes";
              b.actions!.push([
                k + " · " + f[k],
                () => this.set(k, f[k] === "yes" ? "no" : "yes"),
                f[k] === "yes",
              ]);
            }
            b.actions!.push([
              "Save limits",
              () =>
                this.ask(
                  "Apply changes to every " + p.name + " subscriber?",
                  "/launch/limits",
                  config,
                ),
            ]);
          }
        } else
          for (const c of ["monthly", "annual"] as const) {
            const current = this.plans.find((v) => v.name === salon?.plan);
            const action = !current
              ? "Start"
              : p.monthly > current.monthly
                ? "Upgrade"
                : p.monthly < current.monthly
                  ? "Downgrade"
                  : "Renew";
            const text =
              action +
              " to " +
              p.name +
              " · ₹" +
              p[c] +
              " " +
              c +
              " · " +
              salon?.tenantCode +
              " · next term";
            b.actions!.push([
              action + " · " + c,
              () =>
                this.ask(
                  "Request manual billing? " + text,
                  "/subscriptions/change",
                  { plan: p.name, amount: p[c], cycle: c },
                ),
            ]);
          }
        blocks.push(b);
      }
    }
    return blocks;
  }
}
