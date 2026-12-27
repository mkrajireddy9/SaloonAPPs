import { useEffect, useState } from "react";
import {
  Check,
  Edit3,
  FileText,
  Heart,
  MapPin,
  Plus,
  Save,
  X,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { useToast } from "../components/Toast";
import { authenticatedImageUrl } from "../api";
import type { Passport } from "../types";

export function PassportScreen({
  passport,
  onBack,
  onNew,
  onSave,
}: {
  passport: Passport;
  onBack: () => void;
  onNew: () => void;
  onSave: (changes: Partial<Passport>) => void | Promise<void>;
}) {
  passport.styles = passport.styles || [];
  passport.preferences = passport.preferences || [];
  passport.history = passport.history || [];
  const [favorites, setFavorites] = useState<string[]>(() =>
    (passport.styles || [])
      .filter((style) => style.favorite)
      .map((style) => style.name),
  );
  const [notes, setNotes] = useState(passport.notes);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const { showToast } = useToast();
  const [profile, setProfile] = useState({
    guestName: passport.guestName,
    location: passport.location,
    texture: passport.texture,
    length: passport.length,
    preferredStylist: passport.preferredStylist,
  });
  const [expandedImage, setExpandedImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  useEffect(() => {
    setNotes(passport.notes || "");
    setFavorites(
      (passport.styles || [])
        .filter((style) => style.favorite)
        .map((style) => style.name),
    );
    setProfile({
      guestName: passport.guestName || "",
      location: passport.location || "",
      texture: passport.texture || "",
      length: passport.length || "",
      preferredStylist: passport.preferredStylist || "",
    });
  }, [passport]);
  const save = async (changes: Partial<Passport>, successMessage: string) => {
    setSaving(true);
    setMessage("");
    try {
      await onSave(changes);
      showToast(successMessage);
    } catch {
      const errorMessage = "Could not save your changes. Please try again.";
      setMessage(errorMessage);
      showToast(errorMessage, "error");
    } finally {
      setSaving(false);
    }
  };
  const saveProfile = async () => {
    await save(profile, "Profile saved.");
    setEditing(false);
  };
  const toggleFavorite = (name: string) => {
    const next = favorites.includes(name)
      ? favorites.filter((item) => item !== name)
      : [...favorites, name];
    setFavorites(next);
    void save(
      {
        styles: (passport.styles || []).map((style) => ({
          ...style,
          favorite: next.includes(style.name),
        })),
      },
      "Favorite saved.",
    );
  };
  const imageButton = (src: string, title: string, label: string) => {
    const image = authenticatedImageUrl(src || "/images/hair-before.svg");
    return (
      <div
        className="comparison-image"
        role="button"
        tabIndex={0}
        onClick={() => setExpandedImage({ src: image, title })}
        onKeyDown={(event) =>
          event.key === "Enter" && setExpandedImage({ src: image, title })
        }
      >
        <img src={image} alt={title} />
        <span>{label}</span>
        <b>{passport.history[0]?.date || "No visit recorded"}</b>
      </div>
    );
  };
  return (
    <section className="page passport">
      <ShellTitle
        eyebrow="Client history"
        title="Hair Passport"
        copy="Review previous visits, saved styles and hair preferences."
        back="Back to today"
        onBack={onBack}
        action={
          <button className="primary" onClick={onNew}>
            <Plus size={17} />
            New consultation
          </button>
        }
      />
      {message && <p className="save-error passport-message">{message}</p>}
      <div className="halo-consultation-grid">
          <section className="panel guest-card">
            <div className="guest-hero">
              <span className="avatar large yellow">
                {passport.guestName
                  ? passport.guestName
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                  : "G"}
              </span>
              <label>GUEST PROFILE</label>
              {editing ? (
                <input
                  className="profile-input dark-input"
                  value={profile.guestName}
                  onChange={(event) =>
                    setProfile((current) => ({
                      ...current,
                      guestName: event.target.value,
                    }))
                  }
                />
              ) : (
                <h2>{passport.guestName || "Guest profile"}</h2>
              )}
              {editing ? (
                <input
                  className="profile-input dark-input"
                  value={profile.location}
                  onChange={(event) =>
                    setProfile((current) => ({
                      ...current,
                      location: event.target.value,
                    }))
                  }
                />
              ) : (
                <p>
                  <MapPin size={14} />
                  {passport.location || "Location not set"}
                </p>
              )}
              <button
                className="profile-edit"
                disabled={saving}
                onClick={() =>
                  editing ? void saveProfile() : setEditing(true)
                }
              >
                {editing ? (
                  <>
                    <Save size={14} />
                    Save profile
                  </>
                ) : (
                  <>
                    <Edit3 size={14} />
                    Edit profile
                  </>
                )}
              </button>
            </div>
            <div className="guest-facts">
              <p>
                <span>Last visit</span>
                <b>{passport.history[0]?.date || "No visits yet"}</b>
              </p>
              {editing ? (
                <div className="profile-fields">
                  <label>
                    Hair texture
                    <input
                      value={profile.texture}
                      onChange={(event) =>
                        setProfile((current) => ({
                          ...current,
                          texture: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Hair length
                    <input
                      value={profile.length}
                      onChange={(event) =>
                        setProfile((current) => ({
                          ...current,
                          length: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label>
                    Preferred stylist
                    <input
                      value={profile.preferredStylist}
                      onChange={(event) =>
                        setProfile((current) => ({
                          ...current,
                          preferredStylist: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>
              ) : (
                <>
                  <p>
                    <span>Hair profile</span>
                    <b>
                      {passport.texture || "Not set"} ·{" "}
                      {passport.length || "Not set"}
                    </b>
                  </p>
                  <p>
                    <span>Preferred stylist</span>
                    <b>{passport.preferredStylist || "Not set"}</b>
                  </p>
                </>
              )}
              <hr />
              <label>PREFERENCES</label>
              {passport.preferences.length ? (
                <div className="tags">
                  {passport.preferences.map((item) => (
                    <em key={item}>{item}</em>
                  ))}
                </div>
              ) : (
                <p className="empty-passport">No preferences saved yet.</p>
              )}
            </div>
          </section>

          <section className="panel before-after">
            <label>PHOTO RECORD</label>
            <h2>Before & after</h2>
            <p className="image-hint">
              Click either image to view it full size.
            </p>
            <div className="comparison">
              {imageButton(
                passport.beforeImage,
                "Before current hair look",
                "BEFORE",
              )}
              {imageButton(
                passport.afterImage,
                "After final recommended look",
                "AFTER · FINAL RECOMMENDATION",
              )}
            </div>
            <button className="soft wide" onClick={onNew}>
              <Plus size={15} />
              Add final look
            </button>
          </section>
          <section className="panel favourites">
            <div className="panel-head">
              <div>
                <label>STYLE LIBRARY</label>
                <h2>Favourite styles</h2>
              </div>
              <button className="soft" onClick={onNew}>
                <Plus size={15} />
                Add style
              </button>
            </div>
            {passport.styles.length ? (
              <div className="style-grid">
                {passport.styles.map((style) => (
                  <div className="style-card" key={style.name}>
                    <div className={`style-art ${style.tone}`}>
                      <img src={style.image} alt={style.name} />
                    </div>
                    <div>
                      <b>{style.name}</b>
                      <small>{style.meta}</small>
                    </div>
                    <button
                      className="style-favorite"
                      aria-label={`Favourite ${style.name}`}
                      aria-pressed={favorites.includes(style.name)}
                      onClick={() => toggleFavorite(style.name)}
                    >
                      <Heart
                        size={15}
                        fill={
                          favorites.includes(style.name)
                            ? "currentColor"
                            : "none"
                        }
                      />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-passport">
                No saved styles yet. Start a consultation to add one.
              </p>
            )}
          </section>
          <section className="panel history">
            <div className="panel-head">
              <div>
                <label>VISIT TIMELINE</label>
                <h2>Treatment history</h2>
              </div>
              <span className="history-count">
                {passport.history.length} visits
              </span>
            </div>
            {passport.history.length ? (
              <div className="halo-consultation-timeline">{passport.history.map((item) => (
                <div
                  className="history-row"
                  key={`${item.date}-${item.service}-${item.appointmentId || ""}`}
                >
                  <small>{item.date}</small>
                  <div>
                    <b>{item.service}</b>
                    <span>{item.detail}</span>
                  </div>
                  <Check size={15} />
                </div>
              ))}</div>
            ) : (
              <p className="empty-appointments">
                No appointments recorded yet.
              </p>
            )}
          </section>
          <section className="panel memory">
            <label>NOTES AND PREFERENCES</label>
            <h2>Stylist notes</h2>
            <FileText size={19} />
            <textarea aria-label="Stylist notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            <button
              className="soft wide"
              disabled={saving}
              onClick={() => void save({ notes }, "Note saved.")}
            >
              <Check size={15} />
              Save note
            </button>
          </section>
      </div>
      {expandedImage && (
        <div
          className="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={expandedImage.title}
          onClick={() => setExpandedImage(null)}
        >
          <button
            className="image-lightbox-close"
            title="Close image"
            onClick={() => setExpandedImage(null)}
          >
            <X size={20} />
          </button>
          <img
            src={expandedImage.src}
            alt={expandedImage.title}
            onClick={(event) => event.stopPropagation()}
          />
          <span>{expandedImage.title}</span>
        </div>
      )}
    </section>
  );
}
