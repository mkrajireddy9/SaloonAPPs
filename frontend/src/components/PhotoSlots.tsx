import { useQuestion } from "./ActionDialog";
import { Camera, GalleryHorizontal, ImagePlus, Images, Upload, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import {
  authenticatedImageUrl,
  deleteMedia,
  request,
  uploadFile,
} from "../api";
const publicSlots = [
  { kind: "logo", title: "Salon logo", icon: ImagePlus },
  { kind: "cover", title: "Cover photo", icon: GalleryHorizontal },
  { kind: "gallery", title: "Gallery photos", icon: Images },
];
const privateSlots = [
  { kind: "profile", title: "Profile photo", icon: UserRound },
  { kind: "reference", title: "Reference photos", icon: Camera },
];

export function PhotoSlots({ salon = false }: { salon?: boolean }) {
  const ask = useQuestion();
  const [rows, set] = useState<Array<{ id: string; purpose: string }>>([]);
  const [message, status] = useState("");
  const [busy, working] = useState(false);
  const load = () => request<typeof rows>("/media/mine").then(set);
  useEffect(() => {
    void load().catch(() => status("Unable to load images."));
  }, []);
  async function change(kind: string, file?: File, id?: string) {
    if (
      !(await ask({
        title: id ? "Delete photo?" : salon ? "Publish photo?" : "Save private photo?",
        action: id ? "Delete photo" : salon ? "Publish photo" : "Save photo",
        danger: Boolean(id),
        detail: id
          ? "This permanently removes the selected " + kind + " photo."
          : salon
            ? "Publish this photo to Halo customers? Confirm you have permission."
            : "Allow Halo to store this private photo until deleted or its retention period expires?",
      }))
    )
      return;
    try {
      working(true);
      if (id) await deleteMedia("/media/" + id);
      else if (file) await uploadFile(file, true, kind);
      await load();
      status("Saved. Refresh to see updated images across Halo.");
    } catch {
      status("Check image format, size and storage allowance.");
    } finally {
      working(false);
    }
  }
  return (
    <section className="photo-slots" aria-busy={busy}>
      <h3>{salon ? "Salon branding and gallery" : "Private photos"}</h3>
      <p>{salon ? "Visible to Halo customers after you confirm." : "Only upload photos you have permission to share."} JPEG, PNG or WebP.</p>
      <div className="photo-slot-grid">
      {(salon ? publicSlots : privateSlots).map(
        ({kind, title, icon: Icon}) => (
          <div key={kind} className="photo-slot">
            <label className="photo-target">
              <Icon size={26} aria-hidden="true"/>
              <strong>{title}</strong>
              <span><Upload size={16}/> Upload photo</span>
              <input
                type="file"
                disabled={busy}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void change(kind, f);
                  e.target.value = "";
                }}
              />
            </label>
            {rows
              .filter((r) => r.purpose === kind)
              .map((r) => (
                <div key={r.id} className="photo-thumbnail">
                  <img
                    alt={kind}
                    src={authenticatedImageUrl("/media/" + r.id + "?thumb=1")}
                    width={96}
                  />{" "}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void change(kind, undefined, r.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
          </div>
        ),
      )}
      </div>
      {message && <p role="status">{message}</p>}
    </section>
  );
}
