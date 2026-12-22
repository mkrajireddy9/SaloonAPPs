import { useEffect, useState } from "react";
import {
  authenticatedImageUrl,
  deleteMedia,
  request,
  uploadFile,
} from "../api";
export function PhotoSlots({ salon = false }: { salon?: boolean }) {
  const [rows, set] = useState<Array<{ id: string; purpose: string }>>([]);
  const [message, status] = useState("");
  const [busy, working] = useState(false);
  const load = () => request<typeof rows>("/media/mine").then(set);
  useEffect(() => {
    void load().catch(() => status("Unable to load images."));
  }, []);
  async function change(kind: string, file?: File, id?: string) {
    if (
      !window.confirm(
        id
          ? "Delete this image?"
          : salon
            ? "Publish this photo to Halo customers? Confirm you have permission."
            : "Allow Halo to store this private photo until deleted or its retention period expires?",
      )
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
    <section>
      <h3>{salon ? "Salon branding and gallery" : "Private photos"}</h3>
      {(salon ? ["logo", "cover", "gallery"] : ["profile", "reference"]).map(
        (kind) => (
          <div key={kind} style={{ marginBlock: 14 }}>
            <label>
              Upload {kind} photo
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
                <div key={r.id}>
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
      <p role="status">{message}</p>
    </section>
  );
}
