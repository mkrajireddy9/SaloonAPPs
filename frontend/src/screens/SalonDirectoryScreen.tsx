import { servicePrice } from "../servicePricing";
import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Heart, MapPin, Search, Sparkles } from "lucide-react";
import { request, authenticatedImageUrl } from "../api";
import type { PublicSalon, SalonConfig } from "../types";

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

type DirectoryProps = {
  aiEnabled: boolean;
  onExplore: () => void;
  salons: PublicSalon[];
  selectedSalonId?: string;
  onSelect: (id: string) => void;
};

export function SalonBrowser(props: DirectoryProps) {
  const [query, setQuery] = useState("");
  const [detailId, setDetailId] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const [temporary, setTemporary] = useState(false);
  const storageKey = "halo.favoriteSalons";
  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || "[]");
      if (Array.isArray(ids)) setFavorites(ids.filter(id => typeof id === "string"));
    } catch { setTemporary(true); }
  }, []);
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(value => value !== id) : [...favorites, id];
    setFavorites(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { setTemporary(true); }
  }
  const detail = props.salons.find(item => item.id === detailId);
  return (
    <section className="page halo-directory">
      <SalonDirectoryScreen {...props} query={query} setQuery={setQuery} onSelect={setDetailId}
        saved={{favorites, savedOnly, setSavedOnly, toggleFavorite, temporary}} />
      {detail && <SalonDetails key={detail.id} salon={detail} close={() => setDetailId("")} book={() => props.onSelect(detail.id)} />}
    </section>
  );
}

export function SalonDirectoryScreen({
  aiEnabled,
  onExplore,
  salons,
  selectedSalonId,
  onSelect,
  saved,
  query = "",
  setQuery,
}: DirectoryProps & {
  saved?: { favorites: string[]; savedOnly: boolean; setSavedOnly: (value: boolean) => void;
    toggleFavorite: (id: string) => void; temporary: boolean };
  query?: string; setQuery?: (value: string) => void }) {
  const matches = salons.filter(item =>
    (!saved?.savedOnly || saved.favorites.includes(item.id)) &&
    [item.name, item.location, ...item.services, ...item.stylists,
      ...item.branches.flatMap(branch => [branch.name, branch.location])]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <>
      <div className="discover-banner">
        <h1>Discover <em>salons</em></h1>
        <p>Find a salon by neighbourhood, service or stylist.</p>
        <label className="discover-search">
          <Search size={20} aria-hidden="true" />
          <input type="search" aria-label="Search salons" placeholder="Salon, area or service"
            value={query} onChange={event => setQuery?.(event.target.value)} />
        </label>
      </div>
      <div className="discover-results">
        <div>
          <div className="discover-toolbar">
          <h2 aria-live="polite" className="discover-count">
            {saved?.savedOnly ? "Saved salons" : query.trim() ? "Search results" : "Available salons"} <span>{matches.length}</span>
          </h2>
          {saved && <button className="saved-filter" aria-pressed={saved.savedOnly}
            onClick={() => saved.setSavedOnly(!saved.savedOnly)}>
            <Heart size={16}/> Saved ({salons.filter(s => saved.favorites.includes(s.id)).length})
          </button>}
          </div>
          {saved?.savedOnly && <p className="saved-note">{saved.temporary ? "Saved for this visit only." : "Saved on this browser."}</p>}
          {matches.length === 0 && <p className="empty-state">{saved?.savedOnly && !query.trim() ? "No saved salons available. Turn off Saved and tap a heart to add a salon." : salons.length ? "No matches. Try another location or service." : "Salons will appear here when they open bookings."}</p>}
          <div className="discover-list">
            {matches.map(salon => (
              <article className="panel discover-place" key={salon.id}>
                <Cover salon={salon} />
                {saved && <button className="save-salon" aria-label={`Save ${salon.name} on this browser`}
                  aria-pressed={saved.favorites.includes(salon.id)} onClick={() => saved.toggleFavorite(salon.id)}>
                  <Heart size={19}/>
                </button>}
                {salon.id === selectedSalonId && <span className="discover-selected"><CheckCircle2 size={14}/> Selected</span>}
                <div className="discover-info">
                  <h3>{salon.name}</h3>
                  <p><MapPin size={15} /> {salon.location} {salon.distanceKm != null && <>· {salon.distanceKm.toFixed(1)} km</>}</p>
                  <p><span>{salon.services.length} {salon.services.length === 1 ? "service" : "services"}</span> · <span>{salon.stylists.length} {salon.stylists.length === 1 ? "stylist" : "stylists"}</span></p>
                  {!!salon.services.length && <div className="halo-directory-tags">
                    {salon.services.slice(0,3).map(service => <span key={service}>{service}</span>)}
                  </div>}
                  <button className="primary" onClick={() => onSelect(salon.id)}>
                    View salon <ArrowRight size={16}/>
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
        {aiEnabled && <aside className="discover-ai">
          <span><Sparkles size={18}/> HALO AI STUDIO</span>
          <h2>Try a new look</h2>
          <p>Preview hairstyles on your photo before you book.</p>
          <button onClick={onExplore}>Explore hairstyles <ArrowRight size={16}/></button>
        </aside>}
      </div>
    </>
  );
}

function Cover({ salon }: { salon: PublicSalon }) {
  return <div className="halo-directory-cover" aria-hidden="true">
    <SalonPhoto salon={salon}/>
  </div>;
}

function SalonDetails({ salon, close, book }: { salon: PublicSalon; close: () => void; book: () => void }) {
  const [config, setConfig] = useState<SalonConfig | null>();
  useEffect(() => {
    let current = true;
    void request<SalonConfig>(`/salon/${salon.id}`)
      .then(data => { if (current) setConfig(data); })
      .catch(() => { if (current) setConfig(null); });
    return () => { current = false; };
  }, [salon.id]);

  return (
    <dialog className="halo-directory-dialog discover-details" ref={node => { if (node && !node.open) node.showModal(); }}
      onCancel={close} aria-labelledby="salon-name">
      <div className="halo-directory-bar">
        <h2 id="salon-name">{salon.name}</h2>
        <button className="soft" onClick={close}>Back to salons</button>
      </div>
      <div className="halo-directory-scroll">
        <Cover salon={salon}/>
        <h3>Location and hours</h3>
        <p><MapPin size={15}/> {salon.location}</p>
        {config?.openingHours && <p>{config.openingHours.open} – {config.openingHours.close}
          {!!config.closedDays?.length && <> · Closed {config.closedDays.join(", ")}</>}</p>}
        {salon.branches.map(branch => <div className="halo-directory-note" key={branch.id}>
          <b>{branch.name}</b>
          <p>{branch.location} {branch.contact}</p>
          {branch.openingHours && <p>{branch.openingHours.open} – {branch.openingHours.close}
            {!!branch.closedDays?.length && <> · Closed {branch.closedDays.join(", ")}</>}</p>}
        </div>)}
        <h3>Services and prices</h3>
        {!config && <p role="status">{config === null ? "Prices are unavailable." : "Loading prices…"}</p>}
        {(config?.services ?? salon.services).map(name => {
          const item = config?.serviceDetails?.find(service => service.name === name && service.active !== false);
          return <div className="halo-directory-line" key={name}><b>{name}</b>
            {item && <span>{item.durationMinutes} min · <strong>₹{servicePrice(item).toLocaleString("en-IN")}</strong></span>}
          </div>;
        })}
        <h3>Team</h3>
        <div className="halo-directory-tags">{(config?.stylists ?? salon.stylists).map(name => <span key={name}>{name}</span>)}</div>
      </div>
      <button className="primary" onClick={book}>Book appointment <ArrowRight size={16}/></button>
    </dialog>
  );
}
