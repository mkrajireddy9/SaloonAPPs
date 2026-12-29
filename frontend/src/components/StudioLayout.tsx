import {authenticatedImageUrl} from "../api";
import {LaunchPanel} from "./LaunchPanel"
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  BarChart3,
  Settings2,
  Search,
  PanelLeft,
  ChevronDown,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CircleHelp,
  Home,
  LogOut,
  MapPin,
  Menu,
  Package,
  Palette,
  Plus,
  Receipt,
  Star,
  BadgeCheck,
  CreditCard,
  Sparkles,
  Tag,
  UserRound,
  Users,
  X,
} from "lucide-react";
import type { Role } from "../types";
import type { Appointment } from "../types";
import { defaultTheme, type ThemeConfig } from "../theme";
import { request } from "../api";

export type View =
  | "today"
  | "new"
  | "scan"
  | "report"
  | "passport"
  | "appointments"
  | "salons"
  | "register-sales"
  | "team-access"
  | "integrations"
  | "subscriptions"
  | "studio"
  | "reviews"
  | "memberships"
  | "billing"
  | "salon"
  | "price-list"
  | "products"
  | "tools"
  | "platform-salons"
  | "customers"
  | "account"
  | "ai-hairstyle";
export function StudioLayout({
  view,
  setView,
  role,
  platformAdmin = false,
  onLogout,
  notifications,
  aiEnabled = false,
  guestSalonSelected = false,
  children,
}: {
  view: View;
  setView: (view: View) => void;
  role: Role;
  platformAdmin?: boolean;
  onLogout: () => void;
  notifications: Appointment[];
  aiEnabled?: boolean;
  guestSalonSelected?: boolean;
  children: ReactNode;
}) {
  const finder = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState("");
  useEffect(() => {
    if (role !== "admin" && !platformAdmin) return;
    function openFinder(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" ||
          document.querySelector("dialog[open], [aria-modal=true]")) return;
      event.preventDefault();
      finder.current?.showModal();
    }
    window.addEventListener("keydown", openFinder);
    return () => window.removeEventListener("keydown", openFinder);
  }, [role, platformAdmin]);
  const [compact, setCompact] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!profileOpen) return;
    function closeOutside(event: Event) {
      if (event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfileOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, [profileOpen]);
  const [mobileNav, setMobileNav] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [currentLocation, setCurrentLocation] = useState(
    "Detecting location...",
  );
  const [theme, setTheme] = useState<ThemeConfig>(defaultTheme);
  const [branding,enableBranding]=useState(false);
  const [themeReady, setThemeReady] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [displayName, setDisplayName] = useState(
    role === "admin" ? "Studio admin" : "Guest",
  );
  useEffect(() => {
    void request<ThemeConfig>("/salon/theme")
      .then((savedTheme) => {enableBranding(!!savedTheme.brandName);setTheme({ ...defaultTheme, ...savedTheme })})
      .catch(() => undefined)
      .finally(() => setThemeReady(true));
  }, []);
  useEffect(() => {
    if (!branding || platformAdmin || !themeReady || role !== "admin") return;
    const timer = window.setTimeout(() => {
      void request<ThemeConfig>("/salon/theme", {
        method: "PUT",
        body: JSON.stringify(theme),
      }).catch(() => undefined);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [branding,theme, themeReady, role, platformAdmin]);
  useEffect(() => {
    const token = localStorage.getItem("halo-token");
    try {
      const payload = token
        ? (JSON.parse(atob(token.split(".")[1])) as { name?: string })
        : {};
      if (payload.name) setDisplayName(payload.name);
    } catch {
      /* optional display metadata */
    }
  }, [role]);
  useEffect(() => {
    const locked = guideOpen || settingsOpen || notificationsOpen;
    document.body.style.overflow = locked ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [guideOpen, settingsOpen, notificationsOpen]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    let timeout: number | undefined;
    const onScroll = () => {
      setIsScrolling(true);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setIsScrolling(false), 180);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(timeout);
    };
  }, []);
  useEffect(() => {
    if (!navigator.geolocation) {
      setCurrentLocation("Location unavailable");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const response = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=en`,
          );
          if (!response.ok) throw new Error("Location lookup failed");
          const data = (await response.json()) as {
            locality?: string;
            city?: string;
            principalSubdivision?: string;
          };
          const area = data.locality;
          const city = data.city || data.principalSubdivision;
          const location =
            [area, city].filter(Boolean).join(", ") ||
            `${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)}`;
          setCurrentLocation(location);
          if (role === "user")
            void request("/customers/me", {
              method: "PATCH",
              body: JSON.stringify({ location }),
            }).catch(() => undefined);
        } catch {
          const location = `${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)}`;
          setCurrentLocation(location);
          if (role === "user")
            void request("/customers/me", {
              method: "PATCH",
              body: JSON.stringify({ location }),
            }).catch(() => undefined);
        }
      },
      () => setCurrentLocation("Location unavailable"),
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 8000 },
    );
  }, []);
  const go = (next: View) => {
    setView(next);
    setMobileNav(false);
    setProfileOpen(false);
  };
  const workspace = platformAdmin ? "Platform Admin" : role === "admin" ? "Salon Admin" : "Customer";
  type Item = [View, string, typeof Home];
  const groups: [string, Item[]][] = platformAdmin ? [
    ["Network", [["studio", "Overview", BarChart3], ["platform-salons", "Salon management", Building2]]],
    ["Operations", [["subscriptions", "Subscriptions", CreditCard], ["integrations", "Notifications and integrations", Bell]]],
  ] : role === "admin" ? [
    ["Workspace", [["today", "Today", Home], ["register-sales", "Salon register", Receipt], ["customers", "Customers", Users], ["studio", "Studio data", BarChart3]]],
    ["Guest services", [["reviews", "Reviews", Star], ["memberships", "Memberships", BadgeCheck], ["billing", "Billing", CreditCard]]],
    ["Consultations", [["new", "New consultation", Plus], ["passport", "Hair Passports", BookOpen]]],
    ["Salon management", [["salon", "Salon setup", Settings2], ["price-list", "Services & prices", Tag], ["products", "Products", Package], ["team-access", "Team access", Users], ["subscriptions", "My subscription", CreditCard], ["integrations", "Notifications and integrations", Bell]]],
  ] : [
    ["Explore", [["salons", "Discover", MapPin]]],
    ["My salon", [
      ...(guestSalonSelected ? [
        ["appointments", "Appointments", CalendarDays],
        ["tools", "Reviews & payments", CreditCard],
        ["price-list", "Prices & offers", Tag],
        ["products", "Products", Package],
        ...(aiEnabled ? [["ai-hairstyle", "AI hairstyle", Sparkles]] : []),
      ] as Item[] : []),
      ["account", "Profile", UserRound],
    ]],
  ];
  const destinations = groups.flatMap(([group, items]) => items
    .filter(([, label]) => (label + " " + group).toLowerCase().includes(term.trim().toLowerCase())));
  function jumpTo(id: View) {
    finder.current?.close();
    go(id);
  }
  const current = view === "scan" || view === "report" ? "new" : view;
  const section = groups.flatMap(([, items]) => items).find(([id]) => id === current)?.[1];
  // Use the web palette for uncustomized salons without rewriting stored theme values.
  const custom = branding && (theme.sidebar !== "#20352d" || theme.primary !== "#b9533a" ||
    theme.surface !== "#f7f5f0" || theme.ink !== "#25372f");
  const cssVars = custom ? {
    "--rust": theme.primary,
    "--dark": theme.sidebar,
    "--cream": theme.surface,
    "--ink": theme.ink,
  } as CSSProperties : undefined;
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const timeLabel = now.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="app workspace" data-customer={role === "user" || undefined} data-compact={compact || undefined} data-custom={custom || undefined} style={cssVars} onKeyDown={event => { if (event.key === "Escape") { setMobileNav(false); setProfileOpen(false); } }}>
      {mobileNav && (
        <button
          className="mobile-nav-backdrop"
          aria-label="Close menu"
          onClick={() => setMobileNav(false)}
        />
      )}
      <aside id="workspace-nav" className={mobileNav ? "sidebar open" : "sidebar"}>
        <button className="brand" onClick={() => go(platformAdmin ? "studio" : role === "admin" ? "today" : "salons")}>
          {theme.logoUrl ? (
            <img
              className="brand-image"
              src={authenticatedImageUrl(theme.logoUrl)}
              alt={theme.brandName}
            />
          ) : (
            <span className="brand-mark">{theme.logoMark}</span>
          )}
          <div>
            <strong>{theme.brandName.toLowerCase() === "halo" ? "Halo" : theme.brandName}</strong>
            <small>{workspace}</small>
          </div>
        </button>
        <nav aria-label={workspace}>
          {groups.map(([name, items]) => (
            <div key={name} className="workspace-group">
              <p>{name}</p>
              {items.map(([id, label, Icon]) => (
                <Nav key={id} active={current === id} icon={<Icon size={18} />} label={label} onClick={() => go(id)} />
              ))}
            </div>
          ))}
        </nav>
        <div className="halo-note">
          <MapPin size={16} /><span>{currentLocation}</span>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="icon-button menu" aria-label="Toggle navigation" aria-expanded={mobileNav} aria-controls="workspace-nav"
            onClick={() => setMobileNav(!mobileNav)}
          >
            <Menu size={20} />
          </button>
          {role === "admin" && <button className="rail-toggle" aria-label="Compact sidebar" aria-pressed={compact} onClick={() => setCompact(!compact)}><PanelLeft size={18}/></button>}
          <div className="crumb"><span>{workspace}</span><i>/</i><strong>{section}</strong></div>
          <div className="top-actions">
            {(role === "admin" || platformAdmin) && <>
              <button className="find-page" aria-label="Find a page" title="Find a page (⌘K or Ctrl K)"
                onClick={() => finder.current?.showModal()}><Search size={17}/></button>
              <dialog className="page-finder" aria-label="Find a page" ref={finder} onClose={() => setTerm("")}>
                <div>
                  <Search size={19}/>
                  <input aria-label="Search pages" placeholder="Jump to a page…" value={term}
                    onChange={event => setTerm(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === "Enter" && destinations.length && !event.nativeEvent.isComposing)
                        jumpTo(destinations[0][0]);
                    }}/>
                  <button aria-label="Close page search" onClick={() => finder.current?.close()}><X size={18}/></button>
                </div>
                {!destinations.length && <p>No matching pages</p>}
                {destinations.map(([id, label, Icon]) => (
                  <button key={id} onClick={() => jumpTo(id)}><Icon size={17}/>{label}</button>
                ))}
              </dialog>
            </>}
            <LaunchPanel/>
            <button
              className="notification-trigger"
              title="Open notifications"
              onClick={() => setNotificationsOpen(!notificationsOpen)}
            >
              <Bell size={17} />
              {role === "admin" && notifications.length > 0 && (
                <em>{notifications.length}</em>
              )}
            </button>
            <div className="profile-control" ref={profileRef}>
              <button className="profile-trigger" aria-label="Account menu" aria-expanded={profileOpen}
                onClick={() => setProfileOpen(!profileOpen)}>
                <span className="workspace-avatar">{initials}</span>
                <ChevronDown size={14}/>
              </button>
              {profileOpen && <div className="profile-popover" onClick={() => setProfileOpen(false)}>
                <strong>{displayName}</strong>
                <small>{dateLabel} · {timeLabel}</small>
                <small><MapPin size={14}/> {currentLocation}</small>
                <button onClick={() => setGuideOpen(true)}><CircleHelp size={16}/>Quick guide</button>
                {branding && <button onClick={() => setSettingsOpen(true)}><Palette size={16}/>Customize theme and logo</button>}
                <button onClick={onLogout}><LogOut size={16}/>Sign out</button>
              </div>}
            </div>
          </div>
        </header>
        {settingsOpen && (
          <ThemePanel
            theme={theme}
            onChange={setTheme}
            onClose={() => setSettingsOpen(false)}
          />
        )}{" "}
        {notificationsOpen && (
          <NotificationPanel
            role={role}
            notifications={notifications}
            onClose={() => setNotificationsOpen(false)}
          />
        )}{" "}
        {guideOpen && (
          <QuickGuide role={role} onClose={() => setGuideOpen(false)} />
        )}{" "}
        {children}
      </main>
      <MobileBottomNav
        platformAdmin={platformAdmin}
        role={role}
        view={view}
        guestSalonSelected={guestSalonSelected}
        onNavigate={go}
        scrolling={isScrolling}
      />
    </div>
  );
}
function Nav({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      className={active ? "nav-item active" : "nav-item"}
      title={label} aria-label={label}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
    >
      {icon}
      <span>{label}</span>
      {badge && <em>{badge}</em>}
    </button>
  );
}

function MobileBottomNav({
  platformAdmin,
  role,
  view,
  guestSalonSelected,
  onNavigate,
  scrolling,
}: {
  role: Role;
  view: View;
  guestSalonSelected: boolean;
  onNavigate: (view: View) => void;
  scrolling: boolean;
  platformAdmin: boolean;
}) {
  const items = platformAdmin
    ? [
        { view: "studio" as View, label: "Overview", icon: <BarChart3 size={17} /> },
        { view: "platform-salons" as View, label: "Salons", icon: <Building2 size={17} /> },
        { view: "subscriptions" as View, label: "Plans", icon: <Tag size={17} /> },
        { view: "integrations" as View, label: "Alerts", icon: <BarChart3 size={17} /> },
      ]
    : role === "admin"
      ? [
          { view: "today" as View, label: "Today", icon: <Home size={17} /> },
          {
            view: "studio" as View,
            label: "Studio",
            icon: <BarChart3 size={17} />,
          },
          {
            view: "customers" as View,
            label: "Customers",
            icon: <Users size={17} />,
          },
          { view: "new" as View, label: "New", icon: <Plus size={18} /> },
          { view: "integrations" as View, label: "Alerts", icon: <BarChart3 size={17} /> },
        ]
      : [
          {
            view: "salons" as View,
            label: "Find salon",
            icon: <MapPin size={17} />,
          },
          { view: "account" as View, label: "Account", icon: <Users size={17} /> },
          ...(guestSalonSelected
            ? [
                {
                  view: "appointments" as View,
                  label: "Visits",
                  icon: <CalendarDays size={17} />,
                },
                {
                  view: "price-list" as View,
                  label: "Prices",
                  icon: <Tag size={17} />,
                },
                {
                  view: "products" as View,
                  label: "Products",
                  icon: <Package size={17} />,
                },
              ]
            : []),
        ];
  return (
    <nav
      className={
        scrolling ? "mobile-bottom-nav scrolling" : "mobile-bottom-nav"
      }
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      aria-label="Primary mobile navigation"
    >
      {items.map((item) => (
        <button
          key={item.view}
          className={
            view === item.view ||
            (item.view === "new" && ["scan", "report"].includes(view))
              ? "active"
              : ""
          }
          onClick={() => onNavigate(item.view)}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function ThemePanel({
  theme,
  onChange,
  onClose,
}: {
  theme: ThemeConfig;
  onChange: (theme: ThemeConfig) => void;
  onClose: () => void;
}) {
  const update = (key: keyof ThemeConfig, value: string) =>
    onChange({ ...theme, [key]: value });
  return (
    <aside className="theme-panel">
      <div className="theme-panel-head">
        <div>
          <label>STUDIO CUSTOMIZATION</label>
          <h2>Make it yours</h2>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          title="Close customization"
        >
          <X size={17} />
        </button>
      </div>
      <label className="theme-field-label">Brand name</label>
      <input
        value={theme.brandName}
        onChange={(e) => update("brandName", e.target.value)}
        placeholder="Your studio name"
      />
      <label className="theme-field-label">Logo image URL</label>
      <input
        value={theme.logoUrl}
        onChange={(e) => update("logoUrl", e.target.value)}
        placeholder="https://... (optional)"
      />
      <div className="theme-inline">
        <div>
          <label className="theme-field-label">Logo mark</label>
          <input
            maxLength={2}
            value={theme.logoMark}
            onChange={(e) => update("logoMark", e.target.value)}
          />
        </div>
        <div>
          <label className="theme-field-label">Primary</label>
          <input
            className="color-input"
            type="color"
            value={theme.primary}
            onChange={(e) => update("primary", e.target.value)}
          />
        </div>
      </div>
      <div className="theme-inline">
        <div>
          <label className="theme-field-label">Sidebar</label>
          <input
            className="color-input"
            type="color"
            value={theme.sidebar}
            onChange={(e) => update("sidebar", e.target.value)}
          />
        </div>
        <div>
          <label className="theme-field-label">Surface</label>
          <input
            className="color-input"
            type="color"
            value={theme.surface}
            onChange={(e) => update("surface", e.target.value)}
          />
        </div>
      </div>
      <button className="theme-reset" onClick={() => onChange(defaultTheme)}>
        Reset to Halo theme
      </button>
    </aside>
  );
}

function QuickGuide({ role, onClose }: { role: Role; onClose: () => void }) {
  const steps =
    role === "admin"
      ? [
          [
            "01",
            "Start with the person",
            "Open New consultation and capture the guest’s goal, length, and texture.",
          ],
          [
            "02",
            "Capture the full picture",
            "Use the guided front, left, right, and optional back scan.",
          ],
          [
            "03",
            "Review together",
            "Use the report, service suggestions, and try-on as conversation starters.",
          ],
          [
            "04",
            "Keep the relationship",
            "Save decisions, notes, favorites, and service history in Hair Passport.",
          ],
        ]
      : [
          [
            "01",
            "Choose a service",
            "Select the appointment type that best matches what you want to discuss.",
          ],
          [
            "02",
            "Request a time",
            "Choose a preferred date, time, stylist, and add useful notes.",
          ],
          [
            "03",
            "Wait for confirmation",
            "Your request appears under My appointments while the studio confirms it.",
          ],
          [
            "04",
            "Build your passport",
            "Your saved styles and visit history help future consultations feel familiar.",
          ],
        ];
  return (
    <div className="guide-backdrop" onClick={onClose}>
      <section
        className="quick-guide-panel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="theme-panel-head">
          <div>
            <label>
              {role === "admin" ? "STYLIST WORKSPACE" : "GUEST WORKSPACE"}
            </label>
            <h2>How Halo works</h2>
          </div>
          <button className="icon-button" onClick={onClose} title="Close guide">
            <X size={17} />
          </button>
        </div>
        <p className="guide-intro">
          A calm path from context to a more confident hair decision.
        </p>
        {steps.map((step) => (
          <div className="guide-step" key={step[0]}>
            <span>{step[0]}</span>
            <div>
              <b>{step[1]}</b>
              <p>{step[2]}</p>
            </div>
          </div>
        ))}
        <button className="primary wide" onClick={onClose}>
          Got it
        </button>
      </section>
    </div>
  );
}

function NotificationPanel({
  role,
  notifications,
  onClose,
}: {
  role: Role;
  notifications: Appointment[];
  onClose: () => void;
}) {
  return (
    <div className="notification-panel">
      <div className="theme-panel-head">
        <div>
          <label>
            {role === "admin" ? "STUDIO NOTIFICATIONS" : "APPOINTMENT UPDATES"}
          </label>
          <h2>
            {notifications.length
              ? `${notifications.length} new request${notifications.length === 1 ? "" : "s"}`
              : "All caught up"}
          </h2>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          title="Close notifications"
        >
          <X size={17} />
        </button>
      </div>
      {notifications.length === 0 ? (
        <p className="notification-empty">
          New appointment requests will appear here.
        </p>
      ) : (
        notifications.map((appointment) => (
          <div className="notification-item" key={appointment.id}>
            <span className="notification-dot" />
            <div>
              <b>{appointment.service}</b>
              <p>
                {appointment.date} · {appointment.time} · {appointment.stylist}
              </p>
              <small>
                {role === "admin"
                  ? "Guest appointment request"
                  : appointment.status}
              </small>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
