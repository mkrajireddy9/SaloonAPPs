import {LaunchPanel} from "../src/components/LaunchPanel"
import {RegisterScreen} from "../src/components/RegisterScreen";
import {BusinessPanel} from "../src/components/BusinessPanel";
import { Link } from "expo-router";
import { target } from "../src/target";
import { displayFace } from "../src/theme";
import { HaloRings } from "../src/components/StudioHeader";
import { useSignOut } from "../src/useSignOut";
import { useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../src/api";
import { useToast } from "../src/components/ToastProvider";
import { MoreScreen } from "../src/screens/MoreScreen";
import { colors, radius, shadows } from "../src/theme";

type Role = "admin" | "platform_admin";
type Me = { email?: string; role?: Role };
type Analytics = {
  totalBookings?: number;
  confirmedBookings?: number;
  requestedBookings?: number;
  cancelledBookings?: number;
  revenue?: number;
  cancellationRate?: number;
  averageVisitValue?: number;
};
type Summary = { analytics?: Analytics; customers?: unknown[] };
type PlatformSalon = {
  id: string;
  name: string;
  location: string;
  tenantCode?: string | null;
  active: boolean;
  admin?: { email?: string; approvalStatus?: string } | null;
};
type PlatformMetrics = { salon: PlatformSalon; metrics?: Analytics };
type AdminRequest = {
  id: string;
  name: string;
  email: string;
  adminApprovalStatus?: string;
  salon?: { name?: string; tenantCode?: string } | null;
};
type PlatformTab = "overview" | "salons" | "requests";

export default function Admin() {
  const { showToast } = useToast();
  const [me, setMe] = useState<Me>({});
  const [summary, setSummary] = useState<Summary | null>(null);
  const [salons, setSalons] = useState<PlatformSalon[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics[]>([]);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [section, setSection] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const identity = await api<Me>("/auth/me");
      if (identity.role !== target.role) {
        throw new Error("This account does not have admin workspace access.");
      }
      setMe(identity);
      if (identity.role === "platform_admin") {
        const [salonList, platformSummary, adminRequests] = await Promise.all([
          api<PlatformSalon[]>("/salon/platform/salons"),
          api<{ items: PlatformMetrics[] }>("/dashboard/platform"),
          api<AdminRequest[]>("/auth/admin-requests"),
        ]);
        setSalons(salonList);
        setMetrics(platformSummary.items || []);
        setRequests(adminRequests);
      } else {
        setSummary(await api<Summary>("/dashboard/summary"));
      }
    } catch (e) {
      setError("load-failed");
      showToast({
        type: "error",
        message: e instanceof Error ? e.message : "Unable to load workspace.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const { logout, signingOut } = useSignOut();

  if(section==="register-sales"&&me.role==="admin")return <RegisterScreen setup={setSection} back={()=>setSection(undefined)}/>;
  if(section==="subscriptions"||(section==="team-access"&&me.role==="admin"))return <BusinessPanel team={section==="team-access"} back={()=>setSection(undefined)}/>;
  if (section && me.role === "admin") {
    return (
      <SafeAreaView style={s.safe}>
        <MoreScreen
          role="admin"
          email={me.email || ""}
          initialSection={section}
          showBack
          onBack={() => setSection(undefined)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.header}>
        <View style={s.headerIdentity}>
          <View style={s.headerAvatar}>
            <Ionicons
              name={target.role === "platform_admin" ? "shield-checkmark" : "sparkles"}
              size={20}
              color={colors.accent}
            />
          </View>
          <View style={s.headerCopy}>
            <Text numberOfLines={1} style={s.eyebrow}>
              {target.role === "platform_admin" ? "PLATFORM OPERATIONS" : "SALON STUDIO"}
            </Text>
            <Text numberOfLines={1} style={s.title}>
              {target.role === "platform_admin" ? "Platform console" : "Salon Admin"}
            </Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={s.headerEmail}>
              {me.email || "Workspace overview"}
            </Text>
          </View>
        </View>
        <Pressable disabled={signingOut} accessibilityRole="button" style={s.signOutButton} onPress={() => void logout()}>
          <Ionicons name="log-out-outline" size={16} color={colors.accent} />
          <Text style={s.signOut}>Sign out</Text>
        </Pressable>
      </View>

      {me.role && <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-evenly"}}>
       <LaunchPanel/>
       {me.role==="admin"&&<Pressable accessibilityRole="button" onPress={()=>setSection("register-sales")} style={{padding:12}}><Text style={s.signOut}>Register</Text></Pressable>}
       <Pressable accessibilityRole="button" onPress={()=>setSection("subscriptions")} style={{padding:12}}><Text style={s.signOut}>{me.role==="admin"?"My subscription":"Subscriptions"}</Text></Pressable>
       {me.role==="admin"&&<Pressable accessibilityRole="button" onPress={()=>setSection("team-access")} style={{padding:12}}><Text style={s.signOut}>Team access</Text></Pressable>}
      </View>}
      {target.role === "admin" && <Link href="/(auth)/close-salon" style={{ color: colors.accentDark, paddingHorizontal: 20, paddingVertical: 10 }}>
        Transfer salon or delete account
      </Link>}
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={s.muted}>Loading workspace...</Text>
        </View>
      ) : error ? (
        <View style={s.content}>
          <View style={s.errorCard}>
            <Text style={s.sectionTitle}>Workspace unavailable</Text>
            <Text style={s.muted}>We could not load the latest admin data.</Text>
            <Action label="Try again" onPress={() => void load()} />
          </View>
        </View>
      ) : me.role === "platform_admin" ? (
        <View style={{ flex: 1 }}>
          <PlatformWorkspace
            salons={salons}
            metrics={metrics}
            requests={requests}
            onRefresh={load}
            onError={(message) => message && showToast({ type: "error", message })}
            onSuccess={(message) => message && showToast({ type: "success", message })}
          />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <StudioWorkspace summary={summary} onSelect={setSection} />
        </View>
      )}
    </SafeAreaView>
  );
}

function StudioWorkspace({
  summary,
  onSelect,
}: {
  summary: Summary | null;
  onSelect: (section: string) => void;
}) {
  const analytics = summary?.analytics;
  const customerCount = Array.isArray(summary?.customers) ? summary.customers.length : 0;

  return (
    <ScrollView
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      <View style={s.dashboardGreeting}>
        <View style={{ flex: 1 }}>
          <Text style={s.greetingEyebrow}>EXECUTIVE OVERVIEW</Text>
          <Text style={s.greetingTitle}>Today at your salon</Text>
          <Text style={s.copy}>Monitor bookings, revenue, and guest relationships in real time.</Text>
        </View>
      </View>

      {/* Luxury Dark KPI Hero */}
      <View style={s.welcomeCard}>
        <HaloRings />
        <View style={s.balanceHeader}>
          <Text style={s.balanceLabel}>CONFIRMED REVENUE</Text>
          <View style={s.pulseBadge}>
            <View style={s.pulseDot} />
            <Text style={s.pulseBadgeText}>Live</Text>
          </View>
        </View>
        <Text style={s.balanceValue}>
          ₹{Number(analytics?.revenue || 0).toLocaleString("en-IN")}
        </Text>
        <View style={s.heroMetricsRow}>
          <View style={s.heroMetricItem}>
            <Text style={s.heroMetricValue}>{analytics?.totalBookings || 0}</Text>
            <Text style={s.heroMetricLabel}>Bookings</Text>
          </View>
          <View style={s.heroMetricDivider} />
          <View style={s.heroMetricItem}>
            <Text style={s.heroMetricValue}>{analytics?.confirmedBookings || 0}</Text>
            <Text style={s.heroMetricLabel}>Confirmed</Text>
          </View>
          <View style={s.heroMetricDivider} />
          <View style={s.heroMetricItem}>
            <Text style={s.heroMetricValue}>
              {analytics?.averageVisitValue
                ? `₹${Math.round(analytics.averageVisitValue).toLocaleString("en-IN")}`
                : `${customerCount}`}
            </Text>
            <Text style={s.heroMetricLabel}>
              {analytics?.averageVisitValue ? "Avg. visit" : "Customers"}
            </Text>
          </View>
        </View>
      </View>

      <Text style={s.sectionTitle}>Quick actions</Text>
      <View style={s.quickGrid}>
        <Action label="Appointments" compact onPress={() => onSelect("appointments")} />
        <Action label="Customers" compact onPress={() => onSelect("customers")} />
        <Action label="Payments & invoices" compact onPress={() => onSelect("payments")} />
        <Action label="Reports & analytics" compact onPress={() => onSelect("reports")} />
      </View>

      <StudioAnalytics analytics={analytics} />

      <Text style={s.sectionTitle}>Studio tools</Text>
      <Text style={s.muted}>Select an area to configure or manage your salon.</Text>

      <ToolGroup
        title="Guest operations"
        items={[
          ["Consultations", "consultations"],
          ["Review moderation", "reviews"],
        ]}
        onSelect={onSelect}
      />
      <ToolGroup
        title="Catalog & branding"
        items={[
          ["Salon setup", "salon"],
          ["Prices & services", "prices"],
          ["Products", "products"],
          ["Offers & banners", "banners"],
          ["Branding", "theme"],
          ["Private media", "media"],
        ]}
        onSelect={onSelect}
      />
      <ToolGroup
        title="Growth & settings"
        items={[
          ["Memberships", "memberships"],
          ["Coupons & rewards", "rewards"],
          ["Hair passport", "passport"],
          ["Notifications", "notifications"],
        ]}
        onSelect={onSelect}
      />
    </ScrollView>
  );
}

function StudioAnalytics({ analytics }: { analytics?: Analytics }) {
  const total = Math.max(analytics?.totalBookings || 0, 1);
  const bars = [
    { label: "Requested", value: analytics?.requestedBookings || 0, color: colors.accent },
    { label: "Confirmed", value: analytics?.confirmedBookings || 0, color: colors.success },
    { label: "Cancelled", value: analytics?.cancelledBookings || 0, color: colors.danger },
  ];
  return (
    <View style={s.analyticsCard}>
      <View style={s.analyticsHeader}>
        <View>
          <Text style={s.analyticsEyebrow}>BOOKING BREAKDOWN</Text>
          <Text style={s.analyticsTitle}>Appointment pipeline</Text>
        </View>
        <View style={s.analyticsIconWrap}>
          <Ionicons name="bar-chart-outline" size={18} color={colors.accentDark} />
        </View>
      </View>
      <View style={s.analyticsStats}>
        <View style={s.analyticsStatBox}>
          <Text style={s.analyticsStatValue}>
            ₹{(analytics?.revenue || 0).toLocaleString("en-IN")}
          </Text>
          <Text style={s.analyticsStatLabel}>Confirmed revenue</Text>
        </View>
        <View style={s.analyticsStatBox}>
          <Text style={s.analyticsStatValue}>{analytics?.cancellationRate || 0}%</Text>
          <Text style={s.analyticsStatLabel}>Cancellation rate</Text>
        </View>
      </View>
      <View style={s.analyticsDivider} />
      {bars.map((bar) => (
        <View key={bar.label} style={s.analyticsRow}>
          <View style={s.analyticsRowTop}>
            <Text style={s.analyticsLabel}>{bar.label}</Text>
            <Text style={s.analyticsCount}>{bar.value}</Text>
          </View>
          <View style={s.analyticsTrack}>
            <View
              style={[
                s.analyticsBar,
                {
                  backgroundColor: bar.color,
                  width: `${Math.max((bar.value / total) * 100, bar.value ? 7 : 0)}%`,
                },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function ToolGroup({
  title,
  items,
  onSelect,
}: {
  title: string;
  items: string[][];
  onSelect: (section: string) => void;
}) {
  return (
    <View style={s.toolSection}>
      <View style={s.groupHeading}>
        <Text style={s.groupTitle}>{title}</Text>
        <View style={s.groupRule} />
      </View>
      <View style={s.toolGrid}>
        {items.map(([label, section]) => (
          <Action key={section} label={label} compact onPress={() => onSelect(section)} />
        ))}
      </View>
    </View>
  );
}

function PlatformWorkspace({
  salons,
  metrics,
  requests,
  onRefresh,
  onError,
  onSuccess,
}: {
  salons: PlatformSalon[];
  metrics: PlatformMetrics[];
  requests: AdminRequest[];
  onRefresh: () => Promise<void>;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive" | "bookings">("all");
  const [tab, setTab] = useState<PlatformTab>("overview");

  const filteredSalons = salons.filter((salon) => {
    const matchesSearch =
      !search.trim() || `${salon.name} ${salon.location}`.toLowerCase().includes(search.trim().toLowerCase());
    const metric = metrics.find((item) => item.salon.id === salon.id);
    const matchesFilter =
      filter === "all" ||
      (filter === "active"
        ? salon.active
        : filter === "inactive"
          ? !salon.active
          : (metric?.metrics?.totalBookings || 0) > 0);
    return matchesSearch && matchesFilter;
  });
  const filteredMetrics = metrics.filter((item) =>
    filteredSalons.some((salon) => salon.id === item.salon.id),
  );
  const activeCount = filteredSalons.filter((salon) => salon.active).length;
  const totals = useMemo(
    () =>
      filteredMetrics.reduce(
        (total, item) => ({
          bookings: total.bookings + (item.metrics?.totalBookings || 0),
          confirmed: total.confirmed + (item.metrics?.confirmedBookings || 0),
          revenue: total.revenue + (item.metrics?.revenue || 0),
        }),
        { bookings: 0, confirmed: 0, revenue: 0 },
      ),
    [filteredMetrics],
  );
  const maximumBookings = Math.max(...filteredMetrics.map((item) => item.metrics?.totalBookings || 0), 1);
  const maximumRevenue = Math.max(...filteredMetrics.map((item) => item.metrics?.revenue || 0), 1);

  const run = async (key: string, action: () => Promise<void>) => {
    setBusy(key);
    onError("");
    try {
      await action();
      await onRefresh();
      onSuccess(successMessage(key));
    } catch (e) {
      onError(e instanceof Error ? e.message : "Action could not be completed.");
    } finally {
      setBusy("");
    }
  };

  const createSalon = () => {
    if (name.trim().length < 2 || location.trim().length < 2) {
      onError("Enter a salon name and location, each at least 2 characters.");
      return;
    }
    void run("create", async () => {
      await api<PlatformSalon>("/salon/platform/salons", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), location: location.trim() }),
      });
      setName("");
      setLocation("");
    });
  };

  return (
    <ScrollView
      contentContainerStyle={s.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      <View style={s.platformHero}>
        <View style={s.platformHeroIcon}>
          <Ionicons name="pulse-outline" size={22} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.platformHeroEyebrow}>ENTERPRISE CONTROL</Text>
          <Text style={s.platformHeroTitle}>Platform health</Text>
          <Text style={s.platformHeroText}>Live tenant activity, approvals, and revenue.</Text>
        </View>
        <Pressable style={s.refreshButton} onPress={() => void onRefresh()} accessibilityLabel="Refresh platform data">
          <Ionicons name="refresh-outline" size={18} color={colors.primary} />
        </Pressable>
      </View>

      {/* Segmented Console Tabs */}
      <View style={s.platformTabs}>
        {(
          [
            ["overview", "Overview", "grid-outline"],
            ["salons", "Salons", "business-outline"],
            ["requests", "Requests", "person-add-outline"],
          ] as const
        ).map(([value, label, icon]) => (
          <Pressable
            key={value}
            style={[s.platformTab, tab === value && s.platformTabActive]}
            onPress={() => setTab(value)}
          >
            <Ionicons
              name={icon}
              size={15}
              color={tab === value ? colors.accent : colors.textMuted}
            />
            <Text style={[s.platformTabText, tab === value && s.platformTabTextActive]}>
              {label}
            </Text>
            {value === "requests" && requests.length > 0 ? (
              <View style={s.requestBadge}>
                <Text style={s.requestBadgeText}>{requests.length}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>

      {tab === "overview" ? (
        <>
          <View style={s.metrics}>
            <Metric label="Total salons" value={filteredSalons.length} icon="business-outline" />
            <Metric label="Active salons" value={activeCount} icon="checkmark-circle-outline" />
            <Metric label="Bookings" value={totals.bookings} icon="calendar-outline" />
            <Metric label="Confirmed" value={totals.confirmed} icon="sparkles-outline" />
            <Metric label="Platform revenue" value={`₹${totals.revenue.toLocaleString("en-IN")}`} icon="trending-up-outline" wide />
          </View>

          <View style={s.card}>
            <View style={s.cardHeading}>
              <View>
                <Text style={s.analyticsEyebrow}>TENANT ACTIVITY</Text>
                <Text style={s.cardSectionTitle}>Bookings by salon</Text>
              </View>
              <Ionicons name="calendar-outline" size={19} color={colors.accentDark} />
            </View>
            {!filteredMetrics.length ? (
              <Text style={s.muted}>No salon activity yet.</Text>
            ) : (
              filteredMetrics.map((item) => {
                const value = item.metrics?.totalBookings || 0;
                return (
                  <View key={item.salon.id} style={s.chartRow}>
                    <View style={s.rowBetween}>
                      <Text style={s.chartLabel}>{item.salon.name}</Text>
                      <Text style={s.chartValue}>{value}</Text>
                    </View>
                    <View style={s.chartTrack}>
                      <View
                        style={[
                          s.chartBar,
                          { width: `${Math.max((value / maximumBookings) * 100, value ? 8 : 0)}%` },
                        ]}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </View>

          <View style={s.card}>
            <View style={s.cardHeading}>
              <View>
                <Text style={s.analyticsEyebrow}>FINANCIAL PULSE</Text>
                <Text style={s.cardSectionTitle}>Revenue by salon</Text>
              </View>
              <Ionicons name="trending-up-outline" size={19} color={colors.success} />
            </View>
            {!filteredMetrics.length ? (
              <Text style={s.muted}>No revenue data yet.</Text>
            ) : (
              filteredMetrics.map((item) => {
                const value = item.metrics?.revenue || 0;
                return (
                  <View key={item.salon.id} style={s.chartRow}>
                    <View style={s.rowBetween}>
                      <Text style={s.chartLabel}>{item.salon.name}</Text>
                      <Text style={s.chartValue}>₹{value.toLocaleString("en-IN")}</Text>
                    </View>
                    <View style={s.chartTrack}>
                      <View
                        style={[
                          s.revenueBar,
                          { width: `${Math.max((value / maximumRevenue) * 100, value ? 8 : 0)}%` },
                        ]}
                      />
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </>
      ) : tab === "salons" ? (
        <>
          <View style={s.filterCard}>
            <View style={s.cardHeading}>
              <View>
                <Text style={s.analyticsEyebrow}>TENANT DIRECTORY</Text>
                <Text style={s.cardSectionTitle}>Salon workspaces</Text>
              </View>
              <Text style={s.filterResult}>
                {filteredSalons.length}/{salons.length}
              </Text>
            </View>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search salons by name or location"
              placeholderTextColor={colors.textSubtle}
              style={s.input}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterChips}>
              {(
                [
                  ["all", "All"],
                  ["active", "Active"],
                  ["inactive", "Inactive"],
                  ["bookings", "With bookings"],
                ] as const
              ).map(([value, label]) => (
                <Pressable
                  key={value}
                  style={[s.filterChip, filter === value && s.filterChipActive]}
                  onPress={() => setFilter(value)}
                >
                  <Text style={[s.filterChipText, filter === value && s.filterChipTextActive]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          <View style={s.card}>
            <Text style={s.analyticsEyebrow}>ONBOARD NEW TENANT</Text>
            <Text style={s.cardSectionTitle}>Create salon workspace</Text>
            <Text style={s.muted}>Create a tenant and share its code with the salon owner.</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Salon name"
              placeholderTextColor={colors.textSubtle}
              style={s.input}
            />
            <TextInput
              value={location}
              onChangeText={setLocation}
              placeholder="Salon location"
              placeholderTextColor={colors.textSubtle}
              style={s.input}
            />
            <Action
              label={busy === "create" ? "Creating..." : "Create salon"}
              onPress={createSalon}
              disabled={Boolean(busy)}
            />
          </View>

          <Text style={s.sectionTitle}>All workspaces</Text>
          {!salons.length ? (
            <View style={s.card}>
              <Text style={s.muted}>No salons created yet.</Text>
            </View>
          ) : (
            filteredSalons.map((salon) => (
              <View style={s.card} key={salon.id}>
                <View style={s.rowBetween}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={s.cardTitle}>{salon.name}</Text>
                    <Text style={s.muted}>{salon.location}</Text>
                  </View>
                  <View style={[s.statusPill, salon.active ? s.statusActiveBg : s.statusInactiveBg]}>
                    <Text style={salon.active ? s.active : s.inactive}>
                      {salon.active ? "Active" : "Inactive"}
                    </Text>
                  </View>
                </View>
                <View style={s.tenantCodeRow}>
                  <Text style={s.tenantCodeLabel}>TENANT CODE</Text>
                  <Text style={s.code}>{salon.tenantCode || "No tenant code"}</Text>
                </View>
                <Text style={s.adminMeta}>
                  Admin: {salon.admin?.email || "Awaiting registration"}
                </Text>
                <View style={s.inline}>
                  <Action
                    label={salon.active ? "Deactivate" : "Activate"}
                    compact
                    onPress={() =>
                      void run(`status-${salon.id}`, async () => {
                        await api(`/salon/platform/salons/${salon.id}/status`, {
                          method: "PATCH",
                          body: JSON.stringify({ active: !salon.active }),
                        });
                      })
                    }
                    disabled={Boolean(busy)}
                  />
                  <Action
                    label="Rotate code"
                    compact
                    onPress={() =>
                      void run(`rotate-${salon.id}`, async () => {
                        await api(`/salon/platform/salons/${salon.id}/rotate-tenant-code`, {
                          method: "POST",
                        });
                      })
                    }
                    disabled={Boolean(busy)}
                  />
                </View>
              </View>
            ))
          )}
        </>
      ) : (
        <>
          <View style={s.requestIntro}>
            <View style={s.requestIntroIcon}>
              <Ionicons name="person-add-outline" size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.requestIntroTitle}>Owner approvals</Text>
              <Text style={s.requestIntroCopy}>
                Review requests before salon teams can access their workspace.
              </Text>
            </View>
          </View>
          {!requests.length ? (
            <View style={s.emptyCard}>
              <View style={s.emptyIconWrap}>
                <Ionicons name="checkmark-done-outline" size={24} color={colors.success} />
              </View>
              <Text style={s.emptyTitle}>All caught up</Text>
              <Text style={s.muted}>There are no pending admin access requests.</Text>
            </View>
          ) : (
            requests.map((request) => (
              <View style={s.requestCard} key={request.id}>
                <View style={s.rowBetween}>
                  <View style={s.requestAvatar}>
                    <Text style={s.requestAvatarText}>
                      {request.name.slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.cardTitle}>{request.name}</Text>
                    <Text style={s.muted}>{request.email}</Text>
                  </View>
                  <Text style={s.pending}>PENDING</Text>
                </View>
                <Text style={s.requestSalon}>{request.salon?.name || "Unknown salon"}</Text>
                <View style={s.inline}>
                  <Action
                    label="Approve"
                    compact
                    onPress={() =>
                      void run(`approve-${request.id}`, async () => {
                        await api(`/auth/admin-requests/${request.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ approved: true }),
                        });
                      })
                    }
                    disabled={Boolean(busy)}
                  />
                  <Action
                    label="Reject"
                    compact
                    onPress={() =>
                      void run(`reject-${request.id}`, async () => {
                        await api(`/auth/admin-requests/${request.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ approved: false }),
                        });
                      })
                    }
                    disabled={Boolean(busy)}
                  />
                </View>
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

function successMessage(key: string) {
  if (key === "create") return "Salon workspace created.";
  if (key.startsWith("approve-")) return "Admin access approved.";
  if (key.startsWith("reject-")) return "Admin access rejected.";
  if (key.startsWith("status-")) return "Salon status updated.";
  if (key.startsWith("rotate-")) return "Tenant code rotated.";
  return "Changes saved successfully.";
}

function Metric({
  label,
  value,
  icon = "ellipse-outline",
  wide = false,
}: {
  label: string;
  value: number | string;
  icon?: any;
  wide?: boolean;
}) {
  return (
    <View style={[s.metric, wide && s.metricWide]}>
      <View style={s.metricIcon}>
        <Ionicons name={icon} size={17} color={colors.accentDark} />
      </View>
      <Text style={s.metricValue}>{value}</Text>
      <Text style={s.muted}>{label}</Text>
    </View>
  );
}

function Action({
  label,
  onPress,
  disabled = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const icon = actionIcon(label);
  return (
    <Pressable
      disabled={disabled}
      style={[s.action, compact && s.actionCompact, disabled && s.disabled]}
      onPress={onPress}
    >
      <View style={s.actionContent}>
        <View style={s.actionIcon}>
          <Ionicons name={icon} size={16} color={colors.accentDark} />
        </View>
        <Text numberOfLines={2} style={s.actionText}>
          {label}
        </Text>
      </View>
      <View style={s.actionChevron}>
        <Ionicons name="arrow-forward" size={13} color={colors.primary} />
      </View>
    </Pressable>
  );
}

function actionIcon(label: string): any {
  const value = label.toLowerCase();
  if (value.includes("appointment") || value.includes("booking")) return "calendar-outline";
  if (value.includes("customer")) return "people-outline";
  if (value.includes("consultation")) return "chatbubbles-outline";
  if (value.includes("review")) return "star-outline";
  if (value.includes("service") || value.includes("price")) return "cut-outline";
  if (value.includes("product")) return "bag-handle-outline";
  if (value.includes("offer") || value.includes("banner")) return "pricetag-outline";
  if (value.includes("brand")) return "color-palette-outline";
  if (value.includes("media")) return "images-outline";
  if (value.includes("report") || value.includes("analytic")) return "bar-chart-outline";
  if (value.includes("payment") || value.includes("invoice")) return "card-outline";
  if (value.includes("membership")) return "ribbon-outline";
  if (value.includes("reward") || value.includes("coupon")) return "gift-outline";
  if (value.includes("notification")) return "notifications-outline";
  if (value.includes("passport")) return "sparkles-outline";
  if (value.includes("salon") || value.includes("tenant")) return "business-outline";
  if (value.includes("approve")) return "checkmark-circle-outline";
  if (value.includes("reject") || value.includes("deactivate")) return "close-circle-outline";
  if (value.includes("activate")) return "checkmark-circle-outline";
  if (value.includes("rotate")) return "refresh-outline";
  if (value.includes("create")) return "add-circle-outline";
  if (value.includes("try")) return "refresh-outline";
  return "arrow-forward-outline";
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerIdentity: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 },
  headerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,180,204,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,180,204,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: { flex: 1, minWidth: 0, marginLeft: 12 },
  headerEmail: { color: colors.textMutedOnDark, fontSize: 11, marginTop: 2 },
  eyebrow: { color: colors.accent, fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  title: { color: colors.textOnDark, fontSize: 22, ...displayFace, marginTop: 2 },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.08)",
    flexShrink: 0,
  },
  signOut: { color: colors.accent, fontWeight: "700", fontSize: 12 },
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 42 },
  copy: { color: colors.textMuted, lineHeight: 19, fontSize: 13 },
  dashboardGreeting: { marginBottom: 14 },
  greetingEyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, marginBottom: 4 },
  greetingTitle: { color: colors.text, fontSize: 24, ...displayFace, letterSpacing: -0.4, marginBottom: 4 },
  welcomeCard: {
    backgroundColor: colors.primary,
    borderRadius: 22,
    padding: 20,
    marginBottom: 18,
    ...shadows.elevated,
  },
  balanceHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  balanceLabel: { color: colors.accent, fontSize: 10, fontWeight: "700", letterSpacing: 1.4 },
  pulseBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pulseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  pulseBadgeText: { color: colors.textOnDark, fontSize: 10, fontWeight: "700" },
  balanceValue: { color: colors.textOnDark, fontSize: 32, fontWeight: "800", marginTop: 10, letterSpacing: -0.6 },
  heroMetricsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  heroMetricItem: { flex: 1 },
  heroMetricValue: { color: colors.textOnDark, fontSize: 17, fontWeight: "800" },
  heroMetricLabel: { color: colors.textMutedOnDark, fontSize: 11, marginTop: 2 },
  heroMetricDivider: { width: 1, height: 28, backgroundColor: "rgba(255,255,255,0.14)", marginHorizontal: 10 },
  sectionTitle: { color: colors.text, fontSize: 18, ...displayFace, marginTop: 22, marginBottom: 8 },
  muted: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  quickGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", marginBottom: 4 },
  analyticsCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  analyticsHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  analyticsEyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: "700", letterSpacing: 1.3 },
  analyticsTitle: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 3 },
  analyticsIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  analyticsStats: { flexDirection: "row", gap: 12, marginTop: 16 },
  analyticsStatBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  analyticsStatValue: { color: colors.text, fontSize: 19, fontWeight: "800" },
  analyticsStatLabel: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  analyticsDivider: { height: 1, backgroundColor: colors.borderLight, marginVertical: 14 },
  analyticsRow: { marginTop: 9 },
  analyticsRowTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  analyticsLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
  analyticsCount: { color: colors.text, fontSize: 12, fontWeight: "800" },
  analyticsTrack: { height: 8, backgroundColor: colors.secondary, borderRadius: 4, overflow: "hidden", marginTop: 6 },
  analyticsBar: { height: 8, borderRadius: 4 },
  toolSection: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  groupHeading: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  groupTitle: { color: colors.textMuted, fontSize: 11, fontWeight: "700", letterSpacing: 1.1, textTransform: "uppercase" },
  groupRule: { height: 1, backgroundColor: colors.borderLight, flex: 1, marginLeft: 10 },
  toolGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  // Platform Console styles
  platformHero: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
    ...shadows.card,
  },
  platformHeroIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  platformHeroEyebrow: { color: colors.accentDark, fontSize: 9, fontWeight: "700", letterSpacing: 1.3 },
  platformHeroTitle: { color: colors.text, fontWeight: "800", fontSize: 17, marginTop: 2 },
  platformHeroText: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  refreshButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  platformTabs: {
    flexDirection: "row",
    backgroundColor: colors.secondary,
    borderRadius: radius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
    gap: 4,
  },
  platformTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 10,
    borderRadius: 12,
  },
  platformTabActive: { backgroundColor: colors.primary },
  platformTabText: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
  platformTabTextActive: { color: colors.textOnDark },
  requestBadge: {
    backgroundColor: colors.accent,
    borderRadius: 99,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  requestBadgeText: { color: colors.primary, fontSize: 10, fontWeight: "800" },
  metrics: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  metric: {
    width: "48.5%",
    marginBottom: 10,
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  metricWide: { width: "100%" },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },
  metricValue: { color: colors.text, fontSize: 22, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  errorCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 },
  cardSectionTitle: { color: colors.text, fontSize: 17, fontWeight: "800", marginTop: 2 },
  chartRow: { marginTop: 12 },
  chartLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: "600" },
  chartValue: { color: colors.text, fontSize: 13, fontWeight: "800" },
  chartTrack: { height: 8, borderRadius: 4, backgroundColor: colors.secondary, overflow: "hidden", marginTop: 6 },
  chartBar: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  revenueBar: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  filterCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  filterChips: { paddingTop: 12, paddingBottom: 2 },
  filterChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
    backgroundColor: colors.background,
    marginRight: 8,
  },
  filterChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
  filterChipTextActive: { color: colors.textOnDark },
  filterResult: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    padding: 13,
    marginTop: 10,
    color: colors.text,
    fontSize: 14,
  },
  statusPill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  statusActiveBg: { backgroundColor: colors.successBg },
  statusInactiveBg: { backgroundColor: colors.dangerBg },
  active: { color: colors.success, fontSize: 11, fontWeight: "700" },
  inactive: { color: colors.danger, fontSize: 11, fontWeight: "700" },
  tenantCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  tenantCodeLabel: { color: colors.accentDark, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  code: { color: colors.text, fontWeight: "800", letterSpacing: 0.8, fontSize: 13 },
  adminMeta: { color: colors.textMuted, fontSize: 12, marginTop: 10 },
  inline: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 6 },
  requestIntro: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
  },
  requestIntroIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "rgba(255,180,204,0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  requestIntroTitle: { color: colors.textOnDark, fontSize: 16, fontWeight: "800" },
  requestIntroCopy: { color: colors.textMutedOnDark, fontSize: 12, marginTop: 2 },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 28,
    alignItems: "center",
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.successBg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  requestCard: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 10,
    ...shadows.card,
  },
  requestAvatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  requestAvatarText: { color: colors.accent, fontSize: 16, fontWeight: "800" },
  pending: {
    color: colors.warning,
    backgroundColor: colors.warningBg,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    fontSize: 10,
    fontWeight: "800",
    overflow: "hidden",
  },
  requestSalon: { color: colors.text, fontSize: 13, fontWeight: "700", marginTop: 12 },
  action: {
    backgroundColor: colors.background,
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionCompact: { width: "48.5%", flexGrow: 0, marginTop: 8, padding: 11, minHeight: 58 },
  actionContent: { flexDirection: "row", alignItems: "center", flex: 1, minWidth: 0 },
  actionIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 16,
    flexShrink: 1,
    minWidth: 0,
    marginLeft: 8,
  },
  actionChevron: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  disabled: { opacity: 0.5 },
});
