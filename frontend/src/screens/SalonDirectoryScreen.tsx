import { ArrowRight, MapPin, Sparkles } from "lucide-react";
import { authenticatedImageUrl } from "../api";
import type { PublicSalon } from "../types";

function SalonPhoto({ salon }: { salon: PublicSalon }) {
  const photo = salon.galleryImages?.find(url => /^\/media\/[a-z0-9_-]+$/i.test(url) || /^https:\/\//i.test(url));
  if (!photo) return null;
  return (
    <img
      key={photo}
      src={photo.startsWith("/") ? authenticatedImageUrl(photo) : photo}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={event => { event.currentTarget.hidden = true; }}
    />
  );
}

export function SalonDirectoryScreen({
  aiEnabled,
  salons,
  selectedSalonId,
  onSelect,
}: {
  aiEnabled: boolean;
  salons: PublicSalon[];
  selectedSalonId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="page-shell salon-directory-page premium-screen premium-discovery-screen">
      <div className="page-heading">
        <div>
          <label>Appointments</label>
          <h1>Find your salon</h1>
          <p>
            Browse salons, services, and stylists before requesting your
            appointment.
          </p>
        </div>

      </div>
      {aiEnabled && <section className="directory-ai-card">
        <div>
          <span className="directory-ai-kicker">HALO AI STUDIO</span>
          <h2>From your photo to a look that feels like you.</h2>
          <p>Upload once, explore thoughtful ideas, and arrive ready for the conversation.</p>
        </div>
        <div className="directory-ai-mark" aria-hidden="true"><Sparkles size={28} /></div>
      </section>}
      <div className="salon-directory-grid">
        {salons.length === 0 ? (
          <div className="empty-state">
            <h2>No salons available yet.</h2>
            <p>Salons will appear here when they open bookings.</p>
          </div>
        ) : (
          salons.map((salon) => (
            <article
              className={
                salon.id === selectedSalonId
                  ? "salon-directory-card selected"
                  : "salon-directory-card"
              }
              key={salon.id}
            >
              <div className="salon-directory-art">
                <b aria-hidden="true">{salon.name.trim().charAt(0)}</b>
                <SalonPhoto salon={salon} />
                {salon.branches.length > 0 && (
                  <span>
                    {salon.branches.length}{" "}
                    {salon.branches.length === 1 ? "branch" : "branches"}
                  </span>
                )}
              </div>
              <div className="salon-directory-body">
                <div className="salon-directory-title">
                  <div>
                    <h2>{salon.name}</h2>
                    <p>
                      <MapPin size={14} /> {salon.location}
                    </p>
                  </div>
                  {salon.id === selectedSalonId && (
                    <span className="selected-label">SELECTED</span>
                  )}
                </div>
                <div className="salon-directory-meta">
                  <span>{salon.services.length} {salon.services.length === 1 ? "service" : "services"}</span>
                  <span>{salon.stylists.length} {salon.stylists.length === 1 ? "stylist" : "stylists"}</span>
                </div>
                <button
                  className="primary wide"
                  onClick={() => onSelect(salon.id)}
                >
                  {salon.id === selectedSalonId
                    ? "Book at this salon"
                    : "View salon & book"}{" "}
                  <ArrowRight size={16} />
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
