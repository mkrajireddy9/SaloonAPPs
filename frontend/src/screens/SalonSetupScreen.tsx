import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, MapPin, Plus, Scissors, Trash2, UserRound } from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { useToast } from "../components/Toast";
import { SalonMediaUploadPanel } from "../components/SalonMediaUploadPanel";
import type { SalonBranch, SalonConfig } from "../types";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const isValidTime = (value: string) => timePattern.test(value);
const emptyDetail = (name: string) => ({
  name,
  durationMinutes: 60,
  price: 0,
  imageUrl: "",
});
const emptyBranch = (
  name: string,
  location: string,
  config: SalonConfig,
): SalonBranch => ({
  id: `${Date.now()}`,
  name,
  location,
  contact: "",
  active: true,
  openingHours: { ...config.openingHours },
  closedDays: [...config.closedDays],
  services: [...config.services],
  stylists: [...config.stylists],
});

export function SalonSetupScreen({
  config,
  onBack,
  onSave,
}: {
  config: SalonConfig;
  onBack: () => void;
  onSave: (config: SalonConfig) => void | Promise<void>;
}) {
  const [draft, setDraft] = useState(config);
  const [numericDraft, setNumericDraft] = useState<Record<string, string>>({});
  const [service, setService] = useState("");
  const [stylist, setStylist] = useState("");
  const [leaveDates, setLeaveDates] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<"setup" | "media">("setup");
  const qrCanvas = useRef<HTMLCanvasElement>(null);
  const { showToast } = useToast();
  useEffect(() => {
    setDraft(config);
    setNumericDraft({});
  }, [config]);
  const publicSalonUrl = draft.id
    ? `${window.location.origin}/?salon=${encodeURIComponent(draft.id)}`
    : "";
  useEffect(() => {
    if (!qrCanvas.current || !publicSalonUrl) return;
    void QRCode.toCanvas(qrCanvas.current, publicSalonUrl, {
      width: 180,
      margin: 2,
      color: { dark: "#20352d", light: "#fffdfa" },
    });
  }, [publicSalonUrl, activeTab]);
  const details = draft.serviceDetails || draft.services.map(emptyDetail);
  const numericValue = (
    name: string,
    field: "durationMinutes" | "price",
    value: number,
  ) => numericDraft[`${field}-${name}`] ?? String(value);
  const updateNumeric = (
    name: string,
    field: "durationMinutes" | "price",
    raw: string,
  ) => {
    setNumericDraft((current) => ({
      ...current,
      [`${field}-${name}`]: raw,
    }));
    setDraft((current) => ({
      ...current,
      serviceDetails: (current.serviceDetails || details).map((detail) =>
        detail.name === name
          ? { ...detail, [field]: raw === "" ? 0 : Number(raw) }
          : detail,
      ),
    }));
  };
  const schedules = draft.stylistSchedules || {};
  const profiles = draft.stylistProfiles || {};
  const branches = draft.branches?.length
    ? draft.branches
    : [emptyBranch(draft.name, draft.location, draft)];
  const updateBranch = (id: string, changes: Partial<SalonBranch>) =>
    setDraft((current) => ({
      ...current,
      branches: (current.branches || branches).map((branch) =>
        branch.id === id ? { ...branch, ...changes } : branch,
      ),
    }));
  const toggleBranchDay = (branch: SalonBranch, day: string) =>
    updateBranch(branch.id, {
      closedDays: branch.closedDays.includes(day)
        ? branch.closedDays.filter((item) => item !== day)
        : [...branch.closedDays, day],
    });
  const toggleBranchItem = (
    branch: SalonBranch,
    key: "services" | "stylists",
    value: string,
  ) => {
    const all = key === "services" ? draft.services : draft.stylists;
    const selected = branch[key]?.length ? branch[key] : all;
    updateBranch(branch.id, {
      [key]: selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value],
    });
  };
  const save = () => {
    if (details.some(item => !Number.isInteger(item.durationMinutes) || item.durationMinutes < 1 ||
        !Number.isInteger(item.price) || item.price < 0 || numericDraft["price-" + item.name] === "")) {
      showToast("Enter a duration and regular price for each service.", "error");
      return;
    }
    const activeBranches = branches.filter((branch) => branch.active !== false);
    const names = activeBranches.map((branch) =>
      branch.name.trim().toLowerCase(),
    );
    const invalidServices = draft.services.filter(
      (name) => name.trim().length < 2,
    );
    const invalidStylists = draft.stylists.filter(
      (name) => name.trim().length < 2,
    );
    if (!draft.name.trim() || !draft.location.trim()) {
      showToast("Salon name and location are required.", "error");
      return;
    }
    if (
      !isValidTime(draft.openingHours.open) ||
      !isValidTime(draft.openingHours.close) ||
      draft.openingHours.open >= draft.openingHours.close
    ) {
      showToast(
        "Enter valid opening and closing times, with opening before closing.",
        "error",
      );
      return;
    }
    if (invalidServices.length) {
      showToast(
        "Each service name must be at least 2 characters. Remove or rename the highlighted service.",
        "error",
      );
      return;
    }
    if (invalidStylists.length) {
      showToast(
        "Each stylist name must be at least 2 characters. Remove or rename the highlighted stylist.",
        "error",
      );
      return;
    }
    if (!activeBranches.length || new Set(names).size !== names.length) {
      showToast("Add one active branch with unique names.", "error");
      return;
    }
    if (
      activeBranches.some(
        (branch) =>
          !branch.name.trim() ||
          !branch.location.trim() ||
          !isValidTime(branch.openingHours.open) ||
          !isValidTime(branch.openingHours.close) ||
          branch.openingHours.open >= branch.openingHours.close,
      )
    ) {
      showToast("Check each branch name, location, and hours.", "error");
      return;
    }
    const next = {
      ...draft,
      serviceDetails: details,
      branches: branches.map((branch) => ({
        ...branch,
        name: branch.name.trim(),
        location: branch.location.trim(),
        contact: branch.contact?.trim() || "",
        active: branch.active !== false,
      })),
      stylistProfiles: profiles,
      services: draft.services,
      stylists: draft.stylists,
    };
    void Promise.resolve(onSave(next))
      .then(() => showToast("Salon details saved."))
      .catch((error) =>
        showToast(
          error instanceof Error
            ? error.message
            : "Could not save salon details.",
          "error",
        ),
      );
  };
  const toggle = (key: "closedDays", value: string) =>
    setDraft((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((item) => item !== value)
        : [...current[key], value],
    }));
  const addService = () => {
    const name = service.trim();
    if (!name || draft.services.includes(name)) return;
    if (name.length < 2) {
      showToast("Service names must be at least 2 characters.", "error");
      return;
    }
    setDraft((current) => ({
      ...current,
      services: [...current.services, name],
      serviceDetails: [
        ...(current.serviceDetails || current.services.map(emptyDetail)),
        { ...emptyDetail(name), durationMinutes: 0 },
      ],
    }));
    setNumericDraft(current => ({...current, ["price-" + name]: "", ["durationMinutes-" + name]: ""}));
    setService("");
  };
  const addStylist = () => {
    const name = stylist.trim();
    if (!name || draft.stylists.includes(name)) return;
    if (name.length < 2) {
      showToast("Stylist names must be at least 2 characters.", "error");
      return;
    }
    setDraft((current) => ({
      ...current,
      stylists: [...current.stylists, name],
    }));
    setStylist("");
  };
  const updateProfile = (
    name: string,
    key: "bio" | "imageUrl",
    value: string,
  ) =>
    setDraft((current) => ({
      ...current,
      stylistProfiles: {
        ...(current.stylistProfiles || {}),
        [name]: {
          bio: current.stylistProfiles?.[name]?.bio || "",
          imageUrl: current.stylistProfiles?.[name]?.imageUrl || "",
          [key]: value,
        },
      },
    }));
  const toggleWorkingDay = (name: string, day: string) =>
    setDraft((current) => ({
      ...current,
      stylistSchedules: {
        ...(current.stylistSchedules || {}),
        [name]: {
          workingDays: (
            current.stylistSchedules?.[name]?.workingDays ||
            days.filter((item) => !current.closedDays.includes(item))
          ).includes(day)
            ? (current.stylistSchedules?.[name]?.workingDays || []).filter(
                (item) => item !== day,
              )
            : [
                ...(current.stylistSchedules?.[name]?.workingDays ||
                  days.filter((item) => !current.closedDays.includes(item))),
                day,
              ],
          leaveDates: current.stylistSchedules?.[name]?.leaveDates || [],
        },
      },
    }));
  const addLeave = (name: string) => {
    const date = leaveDates[name];
    if (!date) return;
    setDraft((current) => ({
      ...current,
      stylistSchedules: {
        ...(current.stylistSchedules || {}),
        [name]: {
          workingDays: current.stylistSchedules?.[name]?.workingDays || days,
          leaveDates: [
            ...new Set([
              ...(current.stylistSchedules?.[name]?.leaveDates || []),
              date,
            ]),
          ],
        },
      },
    }));
    setLeaveDates((current) => ({ ...current, [name]: "" }));
  };

  return (
    <section className="page salon-setup">
      <ShellTitle
        eyebrow="STUDIO SETUP"
        title="Salon setup"
        copy="Manage branches, services, prices, stylist profiles, schedules, leave, and private media."
        back="Back to studio data"
        onBack={onBack}
        action={null}
      />
      <div
        className="salon-setup-tabs"
        role="tablist"
        aria-label="Salon setup sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "setup"}
          className={activeTab === "setup" ? "soft" : "text-button"}
          onClick={() => setActiveTab("setup")}
        >
          Profile & scheduling
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "media"}
          className={activeTab === "media" ? "soft" : "text-button"}
          onClick={() => setActiveTab("media")}
        >
          Private image uploads
        </button>
      </div>
      {activeTab === "setup" ? (
        <div className="setup-grid halo-studio-setup">
          <div className="halo-studio-stack">
          <section className="panel form-panel">
            <div className="section-label">
              <span className="round-icon peach">
                <MapPin size={16} />
              </span>
              <div>
                <b>Salon profile & hours</b>
                <small>
                  Guests choose a branch before selecting a service and stylist.
                </small>
              </div>
            </div>
            <div className="field">
              <label>Salon name</label>
              <input
                value={draft.name}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </div>
            <div className="field">
              <label>Main location</label>
              <input
                value={draft.location}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
              />
            </div>
            <div className="form-two">
              <label className="field">
                <span>Default opening</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="HH:MM"
                  className="time-input"
                  value={draft.openingHours.open}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      openingHours: {
                        ...current.openingHours,
                        open: event.target.value,
                      },
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>Default closing</span>
                <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        placeholder="HH:MM"
                        className="time-input"
                  value={draft.openingHours.close}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      openingHours: {
                        ...current.openingHours,
                        close: event.target.value,
                      },
                    }))
                  }
                />
              </label>
            </div>
            <div className="field">
              <label>Default closed days</label>
              <div className="tags">
                {days.map((day) => (
                  <button
                    type="button"
                    className={
                      draft.closedDays.includes(day) ? "soft" : "text-button"
                    }
                    key={day}
                    onClick={() => toggle("closedDays", day)}
                  >
                    {day.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section className="panel form-panel">
            <div className="section-label">
              <span className="round-icon sage"><MapPin size={16} /></span>
              <div><b>Branch locations</b><small>Set hours, services and staff for each location.</small></div>
              <span className="halo-studio-pill">{branches.length}</span>
            </div>
            <div className="setup-list branch-list">
              {branches.map((branch) => (
                <div className="setup-item branch-setup-item" key={branch.id}>
                  <div>
                    <div className="branch-heading">
                      <b>{branch.name || "New branch"}</b>
                      <label className="preference-row">
                        <input
                          type="checkbox"
                          checked={branch.active !== false}
                          onChange={(event) =>
                            updateBranch(branch.id, {
                              active: event.target.checked,
                            })
                          }
                        />
                        Active
                      </label>
                    </div>
                    <div className="form-two">
                      <input
                        value={branch.name}
                        aria-label="Branch name"
                        placeholder="Branch name"
                        onChange={(event) =>
                          updateBranch(branch.id, { name: event.target.value })
                        }
                      />
                      <input
                        value={branch.location}
                        aria-label="Branch location"
                        placeholder="Address or location"
                        onChange={(event) =>
                          updateBranch(branch.id, {
                            location: event.target.value,
                          })
                        }
                      />
                    </div>
                    <input
                      value={branch.contact || ""}
                      aria-label="Branch contact"
                      placeholder="Contact phone or email"
                      onChange={(event) =>
                        updateBranch(branch.id, { contact: event.target.value })
                      }
                    />
                    <div className="form-two">
                      <label className="field">
                        <span>Opening</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          placeholder="HH:MM"
                          className="time-input"
                          value={branch.openingHours.open}
                          onChange={(event) =>
                            updateBranch(branch.id, {
                              openingHours: {
                                ...branch.openingHours,
                                open: event.target.value,
                              },
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Closing</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={5}
                          placeholder="HH:MM"
                          className="time-input"
                          value={branch.openingHours.close}
                          onChange={(event) =>
                            updateBranch(branch.id, {
                              openingHours: {
                                ...branch.openingHours,
                                close: event.target.value,
                              },
                            })
                          }
                        />
                      </label>
                    </div>
                    <div className="form-two branch-coordinates">
                      <label className="field">
                        <span>Latitude</span>
                        <input
                          type="number"
                          step="any"
                          min="-90"
                          max="90"
                          value={branch.latitude ?? ""}
                          placeholder="e.g. 17.3850"
                          onChange={(event) =>
                            updateBranch(branch.id, {
                              latitude:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span>Longitude</span>
                        <input
                          type="number"
                          step="any"
                          min="-180"
                          max="180"
                          value={branch.longitude ?? ""}
                          placeholder="e.g. 78.4867"
                          onChange={(event) =>
                            updateBranch(branch.id, {
                              longitude:
                                event.target.value === ""
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        />
                      </label>
                    </div>
                    <small className="branch-location-help">
                      Required for this branch to appear in nearby-location results.
                    </small>
                    <label className="branch-label">Closed days</label>
                    <div className="tags">
                      {days.map((day) => (
                        <button
                          type="button"
                          className={
                            branch.closedDays.includes(day)
                              ? "soft"
                              : "text-button"
                          }
                          key={day}
                          onClick={() => toggleBranchDay(branch, day)}
                        >
                          {day.slice(0, 3)}
                        </button>
                      ))}
                    </div>
                    <label className="branch-label">
                      Services at this branch
                    </label>
                    <div className="tags">
                      {draft.services.map((item) => (
                        <button
                          type="button"
                          className={
                            (branch.services?.length
                              ? branch.services
                              : draft.services
                            ).includes(item)
                              ? "soft"
                              : "text-button"
                          }
                          key={item}
                          onClick={() =>
                            toggleBranchItem(branch, "services", item)
                          }
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                    <label className="branch-label">
                      Stylists at this branch
                    </label>
                    <div className="tags">
                      {draft.stylists.map((item) => (
                        <button
                          type="button"
                          className={
                            (branch.stylists?.length
                              ? branch.stylists
                              : draft.stylists
                            ).includes(item)
                              ? "soft"
                              : "text-button"
                          }
                          key={item}
                          onClick={() =>
                            toggleBranchItem(branch, "stylists", item)
                          }
                        >
                          {item}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    className="icon-button"
                    title="Remove branch"
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        branches: (current.branches || branches).filter(
                          (item) => item.id !== branch.id,
                        ),
                      }))
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
            <div className="add-row">
              <input id="new-branch" placeholder="Branch name · location" />
              <button
                className="soft"
                onClick={() => {
                  const input = document.getElementById(
                    "new-branch",
                  ) as HTMLInputElement;
                  const [name, location] = input.value
                    .split("·")
                    .map((item) => item.trim());
                  if (name) {
                    setDraft((current) => ({
                      ...current,
                      branches: [
                        ...(current.branches || branches),
                        emptyBranch(name, location || name, current),
                      ],
                    }));
                    input.value = "";
                  }
                }}
              >
                <Plus size={15} />
                Add branch
              </button>
            </div>
          </section>
          <section className="panel form-panel">
            <div className="section-label">
              <span className="round-icon butter">
                <Scissors size={16} />
              </span>
              <div>
                <b>Services, price, duration, and image</b>
                <small>Shown in the guest booking catalog.</small>
              </div>
            </div>
            <div className="setup-list">
              {draft.services.map((name) => {
                const item =
                  details.find((detail) => detail.name === name) ||
                  emptyDetail(name);
                return (
                  <div
                    className={`setup-item${name.trim().length < 2 ? " has-validation-error" : ""}`}
                    key={name}
                  >
                    <div>
                      <b>{name}</b>
                      {name.trim().length < 2 && (
                        <small className="validation-help">
                          At least 2 characters required. Rename or remove this service.
                        </small>
                      )}
                      <div className="form-two">
                        <input
                          type="number"
                          min="15"
                          step="15"
                          value={numericValue(
                            name,
                            "durationMinutes",
                            item.durationMinutes,
                          )}
                          aria-label={`${name} duration`}
                          onChange={(event) =>
                            updateNumeric(
                              name,
                              "durationMinutes",
                              event.target.value,
                            )
                          }
                          placeholder="Minutes"
                        />
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={numericValue(name, "price", item.price)}
                          aria-label={`${name} price`}
                          onChange={(event) =>
                            updateNumeric(name, "price", event.target.value)
                          }
                          placeholder="Price"
                        />
                      </div>
                      <input
                        value={item.imageUrl || ""}
                        placeholder="Service image URL"
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            serviceDetails: (
                              current.serviceDetails || details
                            ).map((detail) =>
                              detail.name === name
                                ? { ...detail, imageUrl: event.target.value }
                                : detail,
                            ),
                          }))
                        }
                      />
                    </div>
                    <button
                      className="icon-button"
                      title="Remove service"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          services: current.services.filter(
                            (item) => item !== name,
                          ),
                          serviceDetails: (current.serviceDetails || []).filter(
                            (item) => item.name !== name,
                          ),
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="add-row">
              <input
                value={service}
                onChange={(event) => setService(event.target.value)}
                placeholder="Add a service"
              />
              <button className="soft" onClick={addService}>
                <Plus size={15} />
                Add
              </button>
            </div>
          </section>
          <section className="panel form-panel">
            <div className="section-label">
              <span className="round-icon sage">
                <UserRound size={16} />
              </span>
              <div>
                <b>Stylist profiles and availability</b>
                <small>
                  Working days, leave dates, bio, and profile image.
                </small>
              </div>
            </div>
            <div className="setup-list">
              {draft.stylists.map((name) => {
                const schedule = schedules[name] || {
                  workingDays: days.filter(
                    (day) => !draft.closedDays.includes(day),
                  ),
                  leaveDates: [],
                };
                const profile = profiles[name] || { bio: "", imageUrl: "" };
                return (
                  <div
                    className={`setup-item${name.trim().length < 2 ? " has-validation-error" : ""}`}
                    key={name}
                  >
                    <div>
                      <b>{name}</b>
                      {name.trim().length < 2 && (
                        <small className="validation-help">
                          At least 2 characters required. Rename or remove this stylist.
                        </small>
                      )}
                      <div className="tags">
                        {days.map((day) => (
                          <button
                            type="button"
                            className={
                              schedule.workingDays.includes(day)
                                ? "soft"
                                : "text-button"
                            }
                            key={day}
                            onClick={() => toggleWorkingDay(name, day)}
                          >
                            {day.slice(0, 2)}
                          </button>
                        ))}
                      </div>
                      <div className="form-two">
                        <input
                          placeholder="Stylist bio"
                          value={profile.bio}
                          onChange={(event) =>
                            updateProfile(name, "bio", event.target.value)
                          }
                        />
                        <input
                          placeholder="Profile image URL"
                          value={profile.imageUrl}
                          onChange={(event) =>
                            updateProfile(name, "imageUrl", event.target.value)
                          }
                        />
                      </div>
                      <div className="add-row">
                        <input
                          type="date"
                          value={leaveDates[name] || ""}
                          onChange={(event) =>
                            setLeaveDates((current) => ({
                              ...current,
                              [name]: event.target.value,
                            }))
                          }
                        />
                        <button className="soft" onClick={() => addLeave(name)}>
                          <Plus size={13} />
                          Add leave
                        </button>
                      </div>
                      <small>
                        {schedule.leaveDates.join(" · ") || "No leave dates"}
                      </small>
                    </div>
                    <button
                      className="icon-button"
                      title="Remove stylist"
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          stylists: current.stylists.filter(
                            (item) => item !== name,
                          ),
                        }))
                      }
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="add-row">
              <input
                value={stylist}
                onChange={(event) => setStylist(event.target.value)}
                placeholder="Add a stylist"
              />
              <button className="soft" onClick={addStylist}>
                <Plus size={15} />
                Add
              </button>
            </div>
          </section>
          <div className="panel halo-studio-save">
            <span>{draft.services.length} services · {draft.stylists.length} stylists</span>
            <button className="primary setup-save" onClick={save}>
              <Check size={16} />
              Save salon details
            </button>
          </div>
          </div>
          <aside>
            <section className="panel setup-preview">
              <label>GUEST PREVIEW</label>
              <h2>{draft.name || "Your salon"}</h2>
              <p>
                <MapPin size={13} /> {draft.location || "Add a location"}
              </p>
              <div className="preview-divider" />
              <b>Branches</b>
              {branches
                .filter((branch) => branch.active !== false)
                .map((branch) => (
                  <p key={branch.id}>
                    {branch.name} · {branch.location}
                  </p>
                ))}
              <b className="preview-label">Services</b>
              {draft.services.slice(0, 4).map((item) => (
                <span className="preview-chip" key={item}>
                  {item}
                </span>
              ))}
            </section>
            <section className="panel salon-qr-panel">
              <label>BOOKING QR CODE</label>
              <h2>Let guests find your salon</h2>
              <p>Guests can scan this code to open your public booking page.</p>
              {draft.id ? (
                <>
                  <canvas ref={qrCanvas} aria-label="Salon booking QR code" />
                  <small className="qr-url">{publicSalonUrl}</small>
                  <button
                    className="soft wide"
                    type="button"
                    onClick={() => {
                      if (!qrCanvas.current) return;
                      const link = document.createElement("a");
                      link.download = `${draft.name || "salon"}-booking-qr.png`;
                      link.href = qrCanvas.current.toDataURL("image/png");
                      link.click();
                    }}
                  >
                    Download QR code
                  </button>
                </>
              ) : (
                <p className="qr-empty">
                  Save the salon details first to generate its QR code.
                </p>
              )}
            </section>
          </aside>
        </div>
      ) : (
        <SalonMediaUploadPanel config={config} onSave={onSave} />
      )}
    </section>
  );
}
