import { servicePrice } from "../servicePricing";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  LayoutGrid,
  List,
  MapPin,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { request, authenticatedImageUrl } from "../api";
import type { PublicSalon, SalonConfig } from "../types";

type SortOption = "recommended" | "nearest" | "name" | "services";
type ViewMode = "grid" | "list";
const PAGE_SIZE = 12;

function SalonPhoto({ salon }: { salon: PublicSalon }) {
  const photo = salon.galleryImages?.find(
    (url) => /^\/media\/[a-z0-9_-]+$/i.test(url) || /^https:\/\//i.test(url),
  );
  if (!photo) return null;
  return (
    <img
      key={photo}
      src={photo.startsWith("/") ? authenticatedImageUrl(photo) : photo}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={(event) => {
        event.currentTarget.hidden = true;
      }}
    />
  );
}

function normalizeArea(location?: string) {
  if (!location) return "";
  const trimmed = location.trim();
  if (!trimmed) return "";
  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] || trimmed;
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
      if (Array.isArray(ids)) {
        setFavorites(ids.filter((id) => typeof id === "string"));
      }
    } catch {
      setTemporary(true);
    }
  }, []);

  function toggleFavorite(id: string) {
    const next = favorites.includes(id)
      ? favorites.filter((value) => value !== id)
      : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setTemporary(true);
    }
  }

  const detail = props.salons.find((item) => item.id === detailId);
  return (
    <section className="page halo-directory">
      <SalonDirectoryScreen
        {...props}
        query={query}
        setQuery={setQuery}
        onSelect={setDetailId}
        saved={{ favorites, savedOnly, setSavedOnly, toggleFavorite, temporary }}
      />
      {detail && (
        <SalonDetails
          key={detail.id}
          salon={detail}
          close={() => setDetailId("")}
          book={() => props.onSelect(detail.id)}
        />
      )}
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
  saved?: {
    favorites: string[];
    savedOnly: boolean;
    setSavedOnly: (value: boolean) => void;
    toggleFavorite: (id: string) => void;
    temporary: boolean;
  };
  query?: string;
  setQuery?: (value: string) => void;
}) {
  const [areaFilter, setAreaFilter] = useState("All");
  const [serviceFilter, setServiceFilter] = useState("All");
  const [sortBy, setSortBy] = useState<SortOption>("recommended");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Dynamic areas derived from salons (for filtering 30–40+ salons by neighbourhood/city)
  const areas = useMemo(() => {
    const unique = new Set<string>();
    for (const s of salons) {
      const area = normalizeArea(s.location);
      if (area) unique.add(area);
    }
    return ["All", ...Array.from(unique).sort((a, b) => a.localeCompare(b))];
  }, [salons]);

  // Top popular service chips derived from salons
  const topServices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of salons) {
      for (const svc of s.services || []) {
        const clean = svc.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return [
      "All",
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 8)
        .map(([name]) => name),
    ];
  }, [salons]);

  const hasDistance = useMemo(
    () => salons.some((s) => s.distanceKm != null),
    [salons],
  );

  // Reset pagination whenever filters/search change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [query, areaFilter, serviceFilter, sortBy, saved?.savedOnly]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = salons.filter((item) => {
      if (saved?.savedOnly && !saved.favorites.includes(item.id)) return false;
      if (areaFilter !== "All" && normalizeArea(item.location) !== areaFilter) {
        return false;
      }
      if (
        serviceFilter !== "All" &&
        !item.services.some(
          (svc) => svc.trim().toLowerCase() === serviceFilter.toLowerCase(),
        )
      ) {
        return false;
      }
      if (!q) return true;
      return [
        item.name,
        item.location,
        ...item.services,
        ...item.stylists,
        ...item.branches.flatMap((branch) => [branch.name, branch.location]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === "nearest") {
        return (
          (a.distanceKm ?? Number.MAX_SAFE_INTEGER) -
          (b.distanceKm ?? Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortBy === "name") {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "services") {
        return b.services.length - a.services.length;
      }
      // recommended: selected first, then distance/name
      if (a.id === selectedSalonId && b.id !== selectedSalonId) return -1;
      if (b.id === selectedSalonId && a.id !== selectedSalonId) return 1;
      if (hasDistance) {
        return (
          (a.distanceKm ?? Number.MAX_SAFE_INTEGER) -
          (b.distanceKm ?? Number.MAX_SAFE_INTEGER)
        );
      }
      return a.name.localeCompare(b.name);
    });
  }, [
    salons,
    saved?.savedOnly,
    saved?.favorites,
    areaFilter,
    serviceFilter,
    query,
    sortBy,
    selectedSalonId,
    hasDistance,
  ]);

  const visibleSalons = matches.slice(0, visibleCount);
  const remaining = Math.max(0, matches.length - visibleSalons.length);
  const savedCount = saved
    ? salons.filter((s) => saved.favorites.includes(s.id)).length
    : 0;
  const hasFilters = Boolean(
    query.trim() || areaFilter !== "All" || serviceFilter !== "All" || saved?.savedOnly,
  );

  function resetAllFilters() {
    setQuery?.("");
    setAreaFilter("All");
    setServiceFilter("All");
    saved?.setSavedOnly(false);
    setSortBy("recommended");
  }

  return (
    <>
      {/* Editorial Hero Banner */}
      <div className="discover-banner">
        <div className="discover-banner-copy">
          <h1>
            Discover <em>salons</em>
          </h1>
          <p>Browse verified salons by neighbourhood, service, or stylist.</p>
          <label className="discover-search">
            <Search size={19} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search salons"
              placeholder="Search salon name, area, service or stylist..."
              value={query}
              onChange={(event) => setQuery?.(event.target.value)}
            />
            {query ? (
              <button
                type="button"
                className="discover-search-clear"
                aria-label="Clear search"
                onClick={() => setQuery?.("")}
              >
                <X size={16} />
              </button>
            ) : null}
          </label>
        </div>
      </div>

      {/* Filter & View Controls */}
      <div className="discover-controls">
        <div className="discover-toolbar">
          <div className="discover-count-group">
            <h2 aria-live="polite" className="discover-count">
              {saved?.savedOnly
                ? "Saved salons"
                : query.trim()
                  ? "Search results"
                  : "Available salons"}{" "}
              <span>{matches.length}</span>
            </h2>
            {matches.length > PAGE_SIZE ? (
              <small className="discover-showing">
                Showing {visibleSalons.length} of {matches.length}
              </small>
            ) : null}
          </div>

          <div className="discover-toolbar-actions">
            <label className="discover-sort">
              <span>Sort</span>
              <select
                aria-label="Sort salons"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
              >
                <option value="recommended">Recommended</option>
                {hasDistance ? <option value="nearest">Nearest</option> : null}
                <option value="services">Most services</option>
                <option value="name">Name (A–Z)</option>
              </select>
            </label>

            {saved ? (
              <button
                type="button"
                className="saved-filter"
                aria-pressed={saved.savedOnly}
                onClick={() => saved.setSavedOnly(!saved.savedOnly)}
              >
                <Heart size={15} />
                <span>Saved ({savedCount})</span>
              </button>
            ) : null}

            <div className="discover-view-toggle" role="group" aria-label="View layout">
              <button
                type="button"
                aria-label="Grid view"
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
              >
                <LayoutGrid size={16} />
              </button>
              <button
                type="button"
                aria-label="List view"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
              >
                <List size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Neighbourhood & Service Filter Chips */}
        {areas.length > 2 || topServices.length > 2 ? (
          <div className="discover-chip-bar">
            {areas.length > 2 ? (
              <div className="discover-chips" aria-label="Filter by area">
                {areas.map((area) => (
                  <button
                    key={`area-${area}`}
                    type="button"
                    className="discover-chip"
                    aria-pressed={areaFilter === area}
                    onClick={() => setAreaFilter(area)}
                  >
                    {area === "All" ? "All areas" : area}
                  </button>
                ))}
              </div>
            ) : null}
            {topServices.length > 2 ? (
              <div className="discover-chips" aria-label="Filter by service">
                {topServices.map((svc) => (
                  <button
                    key={`svc-${svc}`}
                    type="button"
                    className="discover-chip is-service"
                    aria-pressed={serviceFilter === svc}
                    onClick={() => setServiceFilter(svc)}
                  >
                    {svc === "All" ? "All services" : svc}
                  </button>
                ))}
              </div>
            ) : null}
            {hasFilters ? (
              <button
                type="button"
                className="discover-reset-btn"
                onClick={resetAllFilters}
              >
                Reset filters
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {saved?.savedOnly && (
        <p className="saved-note">
          {saved.temporary ? "Saved for this visit only." : "Saved on this browser."}
        </p>
      )}

      {/* Results Grid / List */}
      <div className="discover-results">
        <div className="discover-main">
          {matches.length === 0 ? (
            <div className="discover-empty">
              <p className="empty-state">
                {saved?.savedOnly && !query.trim()
                  ? "No saved salons yet. Turn off Saved and tap a heart icon to bookmark a salon."
                  : salons.length
                    ? "No salons match your search or filters."
                    : "Salons will appear here when they open bookings."}
              </p>
              {hasFilters ? (
                <button
                  type="button"
                  className="primary"
                  onClick={resetAllFilters}
                >
                  Clear all filters
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <div
                className={
                  viewMode === "list"
                    ? "discover-list is-list-view"
                    : "discover-list is-grid-view"
                }
              >
                {visibleSalons.map((salon) => {
                  const isSaved = saved?.favorites.includes(salon.id) ?? false;
                  const isSelected = salon.id === selectedSalonId;
                  const extraServices = Math.max(0, salon.services.length - 3);
                  return (
                    <article
                      className={[
                        "panel discover-place",
                        viewMode === "list" ? "is-row" : "",
                        isSelected ? "is-selected" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      key={salon.id}
                    >
                      <div className="discover-media">
                        <Cover salon={salon} />
                        {isSelected ? (
                          <span className="discover-selected">
                            <CheckCircle2 size={13} /> Selected
                          </span>
                        ) : null}
                        {salon.distanceKm != null ? (
                          <span className="discover-distance">
                            {salon.distanceKm.toFixed(1)} km
                          </span>
                        ) : null}
                        {saved ? (
                          <button
                            type="button"
                            className="save-salon"
                            aria-label={`Save ${salon.name} on this browser`}
                            aria-pressed={isSaved}
                            onClick={() => saved.toggleFavorite(salon.id)}
                          >
                            <Heart size={17} />
                          </button>
                        ) : null}
                      </div>

                      <div className="discover-info">
                        <div className="discover-info-top">
                          <h3 title={salon.name}>{salon.name}</h3>
                          <p className="discover-location">
                            <MapPin size={14} />
                            <span>{salon.location || "Location available"}</span>
                          </p>
                          <p className="discover-meta">
                            {salon.services.length}{" "}
                            {salon.services.length === 1 ? "service" : "services"} ·{" "}
                            {salon.stylists.length}{" "}
                            {salon.stylists.length === 1 ? "stylist" : "stylists"}
                            {salon.branches.length > 1
                              ? ` · ${salon.branches.length} branches`
                              : ""}
                          </p>
                          {!!salon.services.length && (
                            <div className="halo-directory-tags">
                              {salon.services.slice(0, 3).map((service) => (
                                <span key={service}>{service}</span>
                              ))}
                              {extraServices > 0 ? (
                                <span className="is-more">+{extraServices}</span>
                              ) : null}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          className="primary discover-cta"
                          onClick={() => onSelect(salon.id)}
                        >
                          <span>View salon</span>
                          <ArrowRight size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination Controls for 30–40+ Salons */}
              {remaining > 0 ? (
                <div className="discover-pagination">
                  <p>
                    Showing {visibleSalons.length} of {matches.length} salons
                  </p>
                  <div className="discover-pagination-actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                    >
                      Show more ({Math.min(remaining, PAGE_SIZE)})
                    </button>
                    {remaining > PAGE_SIZE ? (
                      <button
                        type="button"
                        className="saved-filter"
                        onClick={() => setVisibleCount(matches.length)}
                      >
                        Show all {matches.length}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* AI Studio Promo Rail */}
        {aiEnabled ? (
          <aside className="discover-ai">
            <span>
              <Sparkles size={15} /> HALO AI STUDIO
            </span>
            <h2>Try a new look</h2>
            <p>Preview hairstyles on your photo before you book your salon visit.</p>
            <button type="button" onClick={onExplore}>
              Explore hairstyles <ArrowRight size={15} />
            </button>
          </aside>
        ) : null}
      </div>
    </>
  );
}

function Cover({ salon }: { salon: PublicSalon }) {
  return (
    <div className="halo-directory-cover" aria-hidden="true">
      <SalonPhoto salon={salon} />
    </div>
  );
}

function SalonDetails({
  salon,
  close,
  book,
}: {
  salon: PublicSalon;
  close: () => void;
  book: () => void;
}) {
  const [config, setConfig] = useState<SalonConfig | null>();
  useEffect(() => {
    let current = true;
    void request<SalonConfig>(`/salon/${salon.id}`)
      .then((data) => {
        if (current) setConfig(data);
      })
      .catch(() => {
        if (current) setConfig(null);
      });
    return () => {
      current = false;
    };
  }, [salon.id]);

  return (
    <dialog
      className="halo-directory-dialog discover-details"
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
      onCancel={close}
      aria-labelledby="salon-name"
    >
      <div className="halo-directory-bar">
        <h2 id="salon-name">{salon.name}</h2>
        <button type="button" className="soft" onClick={close}>
          Back to salons
        </button>
      </div>
      <div className="halo-directory-scroll">
        <Cover salon={salon} />
        <h3>Location and hours</h3>
        <p>
          <MapPin size={15} /> {salon.location}
        </p>
        {config?.openingHours && (
          <p>
            {config.openingHours.open} – {config.openingHours.close}
            {!!config.closedDays?.length && (
              <> · Closed {config.closedDays.join(", ")}</>
            )}
          </p>
        )}
        {salon.branches.map((branch) => (
          <div className="halo-directory-note" key={branch.id}>
            <b>{branch.name}</b>
            <p>
              {branch.location} {branch.contact}
            </p>
            {branch.openingHours && (
              <p>
                {branch.openingHours.open} – {branch.openingHours.close}
                {!!branch.closedDays?.length && (
                  <> · Closed {branch.closedDays.join(", ")}</>
                )}
              </p>
            )}
          </div>
        ))}
        <h3>Services and prices</h3>
        {!config && (
          <p role="status">
            {config === null ? "Prices are unavailable." : "Loading prices…"}
          </p>
        )}
        {(config?.services ?? salon.services).map((name) => {
          const item = config?.serviceDetails?.find(
            (service) => service.name === name && service.active !== false,
          );
          return (
            <div className="halo-directory-line" key={name}>
              <b>{name}</b>
              {item && (
                <span>
                  {item.durationMinutes} min ·{" "}
                  <strong>₹{servicePrice(item).toLocaleString("en-IN")}</strong>
                </span>
              )}
            </div>
          );
        })}
        <h3>Team</h3>
        <div className="halo-directory-tags">
          {(config?.stylists ?? salon.stylists).map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
      </div>
      <button type="button" className="primary" onClick={book}>
        Book appointment <ArrowRight size={16} />
      </button>
    </dialog>
  );
}
