import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  AppState,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { FreeMap } from "../../src/components/FreeMap";
import { AccountDrawer } from "../../src/components/AccountDrawer";
import { API_URL, api, getAccessToken, getUserLocation, setUserLocation } from "../../src/api";
import { colors, radius, shadows } from "../../src/theme";

type ServiceDetail = {
  category?: string;
  name: string;
  price?: number;
  discountPercent?: number;
  discountPrice?: number;
  offerText?: string;
  active?: boolean;
  imageUrl?: string;
};
type Salon = {
  id: string;
  name: string;
  location?: string;
  services: string[];
  stylists: string[];
  galleryImages?: string[];
  branches?: {
    id?: string;
    name?: string;
    location?: string;
    contact?: string;
    latitude?: number;
    longitude?: number;
    distanceKm?: number | null;
    active?: boolean;
  }[];
  serviceDetails?: ServiceDetail[];
  distanceKm?: number | null;
  openingHours?: { open: string; close: string };
  closedDays?: string[];
  ratingAverage?: number | null;
  ratingCount?: number;
};
type WishlistEntry = { id: string; salonId: string; createdAt: string; salon: Salon };
type Banner = {
  id: string;
  title: string;
  message: string;
  imageUrl?: string | null;
  actionLabel?: string | null;
  actionUrl?: string | null;
};
type QuickFilter = "all" | "nearby" | "top-rated" | "offers" | "open-now";
type PriceFilter = "any" | "under-1000" | "1000-2000" | "2000-plus";

const categoryIcon = (category: string): keyof typeof Ionicons.glyphMap => {
  const value = category.toLowerCase();
  if (/facial|skin|makeup/.test(value)) return "sparkles-outline";
  if (/spa|massage|wellness/.test(value)) return "leaf-outline";
  if (/nail|manicure|pedicure/.test(value)) return "color-palette-outline";
  if (/colour|color/.test(value)) return "color-fill-outline";
  return "cut-outline";
};
const serviceCategory = (service: unknown) => {
  const value = typeof service === "string" ? service.toLowerCase() : "";
  if (/colour|color|highlight|balayage|gloss/.test(value)) return "Hair Colour";
  if (/spa|massage|facial|skin|wax|thread/.test(value)) return "Wellness";
  if (/nail|manicure|pedicure/.test(value)) return "Nails";
  return "Hair Care";
};
const salonServices = (salon: Salon) =>
  Array.isArray(salon?.services) ? salon.services.filter((item): item is string => typeof item === "string") : [];
const salonBranches = (salon: Salon) =>
  Array.isArray(salon?.branches)
    ? salon.branches.filter((item): item is NonNullable<Salon["branches"]>[number] => Boolean(item && typeof item === "object"))
    : [];
const activeDetails = (salon: Salon) =>
  (Array.isArray(salon?.serviceDetails) ? salon.serviceDetails : []).filter(
    (item) => item && typeof item === "object" && item.active !== false,
  );
const salonPrice = (salon: Salon) => {
  const prices = activeDetails(salon)
    .map((item) => Number(item.discountPrice ?? item.price))
    .filter((price) => Number.isFinite(price) && price > 0);
  return prices.length ? Math.min(...prices) : null;
};
const salonOffer = (salon: Salon) => {
  const details = activeDetails(salon);
  const discount = Math.max(
    ...details.map((item) => {
      if (item.discountPercent) return Number(item.discountPercent);
      if (item.price && item.discountPrice != null && item.discountPrice < item.price)
        return Math.round(((item.price - item.discountPrice) / item.price) * 100);
      return 0;
    }),
    0,
  );
  return details.find((item) => item.offerText)?.offerText || (discount > 0 ? `${discount}% OFF` : null);
};
const salonImage = (salon: Salon) => {
  const galleryFirst = Array.isArray(salon?.galleryImages)
    ? salon.galleryImages.find((item) => typeof item === "string" && item.trim().length > 0)
    : undefined;
  const serviceImg = activeDetails(salon).find((item) => item.imageUrl)?.imageUrl;
  const candidate = galleryFirst || serviceImg;
  return typeof candidate === "string" && (/^https?:\/\//i.test(candidate) || candidate.startsWith("/"))
    ? candidate
    : null;
};
const isSalon = (value: unknown): value is Salon => {
  if (!value || typeof value !== "object") return false;
  const salon = value as Partial<Salon>;
  return typeof salon.id === "string" && typeof salon.name === "string";
};
const uniqueSalons = (items: Salon[]) =>
  Array.from(new Map(items.filter(isSalon).map((salon) => [salon.id, salon])).values());
const distanceBetween = (
  from: { latitude: number; longitude: number },
  to: { latitude?: number; longitude?: number },
) => {
  if (!Number.isFinite(to.latitude) || !Number.isFinite(to.longitude)) return null;
  const radians = (value: number) => (value * Math.PI) / 180;
  const dLat = radians(to.latitude! - from.latitude);
  const dLon = radians(to.longitude! - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude!)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
const carryDistance = (salon: Salon, location: { latitude: number; longitude: number } | null) => {
  if (!location) return salon;
  if (typeof salon.distanceKm === "number" && Number.isFinite(salon.distanceKm)) return salon;
  const distances = salonBranches(salon)
    .map((branch) => branch.distanceKm ?? distanceBetween(location, branch))
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return { ...salon, distanceKm: distances.length ? Math.min(...distances) : null };
};
const validCoordinate = (latitude?: number, longitude?: number): latitude is number =>
  Number.isFinite(latitude) && Number.isFinite(longitude);
const salonCoordinates = (salon: Salon) =>
  salonBranches(salon).find((branch) => validCoordinate(branch.latitude, branch.longitude));

function isOpenNow(salon: Salon) {
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(new Date());
  if (Array.isArray(salon.closedDays) && salon.closedDays.includes(today)) return false;
  const openingHours = salon.openingHours;
  if (!openingHours || typeof openingHours.open !== "string" || typeof openingHours.close !== "string") return null;
  const toMinutes = (value: string) => {
    const [hour, minute] = value.split(":").map(Number);
    return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
  };
  const opening = toMinutes(openingHours.open);
  const closing = toMinutes(openingHours.close);
  if (opening === null || closing === null) return null;
  const now = new Date();
  const current = now.getHours() * 60 + now.getMinutes();
  return current >= opening && current <= closing;
}

export default function Directory() {
  const { hairstyle } = useLocalSearchParams<{ hairstyle?: string }>();
  const [salons, setSalons] = useState<Salon[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [wishlistSalons, setWishlistSalons] = useState<Salon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [profile, setProfile] = useState<{ name?: string; email?: string } | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [radius, setRadius] = useState<number | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [price, setPrice] = useState<PriceFilter>("any");
  const [pricedOnly, setPricedOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [selectedSalonId, setSelectedSalonId] = useState<string | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      let location = await getUserLocation();
      if (!location) {
        const permission = await Location.getForegroundPermissionsAsync();
        if ((await Location.hasServicesEnabledAsync()) && permission.status === Location.PermissionStatus.GRANTED) {
          const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          await setUserLocation(location);
        }
      }
      const query = location
        ? `?latitude=${encodeURIComponent(location.latitude)}&longitude=${encodeURIComponent(location.longitude)}&radiusKm=25`
        : "";
      const wishlistQuery = location
        ? `?latitude=${encodeURIComponent(location.latitude)}&longitude=${encodeURIComponent(location.longitude)}`
        : "";
      const [directory, wishlist] = await Promise.all([
        api<Salon[]>(`/salon/directory${query}`),
        api<WishlistEntry[]>(`/wishlist${wishlistQuery}`).catch(() => [] as WishlistEntry[]),
      ]);
      setSalons(uniqueSalons(directory.map((salon) => carryDistance(salon, location))));
      if (location) setCurrentLocation(location);
      setWishlistIds(wishlist.filter((item) => item && typeof item.salonId === "string").map((item) => item.salonId));
      setWishlistSalons(
        uniqueSalons(wishlist.map((item) => item?.salon).filter(isSalon).map((salon) => carryDistance(salon, location))),
      );
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load salons.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    getAccessToken()
      .then((token) => {
        setAccessToken(token);
        return api<Banner[]>("/banners");
      })
      .then(setBanners)
      .catch(() => setBanners([]));
    api<{ name?: string; email?: string }>("/customers/me")
      .then(setProfile)
      .catch(() => setProfile(null));
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => subscription.remove();
  }, []);

  const categories = useMemo(() => {
    const values = salons.flatMap((salon) => {
      const details = activeDetails(salon);
      return details.length
        ? details.map((item) => item.category || serviceCategory(item.name))
        : salonServices(salon).map(serviceCategory);
    });
    return ["All", ...Array.from(new Set(values))];
  }, [salons]);

  const filteredSalons = useMemo(() => {
    const query = search.trim().toLowerCase();
    return salons
      .filter((salon) => {
        const details = activeDetails(salon);
        const services = salonServices(salon);
        const values = [
          salon.name,
          salon.location,
          ...services,
          ...details.map((item) => item.name),
          ...salonBranches(salon).map((branch) => branch.location || ""),
        ].filter((value): value is string => typeof value === "string");
        const priceValue = salonPrice(salon);
        const matchesSearch = !query || values.some((value) => value.toLowerCase().includes(query));
        const matchesCategory =
          category === "All" ||
          details.some((item) => (item.category || serviceCategory(item.name)) === category) ||
          services.some((item) => serviceCategory(item) === category);
        const matchesRadius = radius === null || (typeof salon.distanceKm === "number" && salon.distanceKm <= radius);
        const matchesRating = rating === null || (salon.ratingAverage ?? 0) >= rating;
        const matchesPrice =
          price === "any" ||
          (price === "under-1000" && priceValue !== null && priceValue < 1000) ||
          (price === "1000-2000" && priceValue !== null && priceValue >= 1000 && priceValue <= 2000) ||
          (price === "2000-plus" && priceValue !== null && priceValue > 2000);
        const matchesPricedOnly = !pricedOnly || priceValue !== null;
        const matchesQuick =
          quickFilter === "all" ||
          (quickFilter === "nearby" && salon.distanceKm !== null && salon.distanceKm !== undefined) ||
          (quickFilter === "top-rated" && (salon.ratingAverage ?? 0) >= 4) ||
          (quickFilter === "offers" && Boolean(salonOffer(salon))) ||
          (quickFilter === "open-now" && isOpenNow(salon) === true);
        return (
          matchesSearch &&
          matchesCategory &&
          matchesRadius &&
          matchesRating &&
          matchesPrice &&
          matchesPricedOnly &&
          matchesQuick
        );
      })
      .sort((a, b) =>
        quickFilter === "nearby"
          ? (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER)
          : (b.ratingAverage ?? -1) - (a.ratingAverage ?? -1) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0),
      );
  }, [salons, search, category, quickFilter, radius, rating, price, pricedOnly]);

  const featured = [...filteredSalons]
    .sort((a, b) => (b.ratingAverage ?? -1) - (a.ratingAverage ?? -1) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0))
    .slice(0, 5);
  const nearby = [...filteredSalons].sort(
    (a, b) => (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER),
  );
  const offers = filteredSalons.filter((salon) => Boolean(salonOffer(salon))).slice(0, 5);
  const heroSalon = featured[0] || salons[0];
  const { width: windowWidth } = useWindowDimensions();
  const promoWidth = Math.max(280, windowWidth - 32);
  const bannerCarouselRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const activeBannerIndexRef = useRef(0);
  const serviceCategories = categories.filter((item) => item !== "All").slice(0, 8);
  const activeFilterCount =
    (radius !== null ? 1 : 0) + (rating !== null ? 1 : 0) + (price !== "any" ? 1 : 0) + (pricedOnly ? 1 : 0);
  const hasRefinements = Boolean(
    search.trim() ||
      category !== "All" ||
      quickFilter !== "all" ||
      radius !== null ||
      rating !== null ||
      price !== "any" ||
      pricedOnly,
  );

  useEffect(() => {
    if (banners.length < 2) return;
    const timer = setInterval(() => {
      const next = (activeBannerIndexRef.current + 1) % banners.length;
      activeBannerIndexRef.current = next;
      setActiveBannerIndex(next);
      bannerCarouselRef.current?.scrollTo({ x: next * (promoWidth + 12), animated: true });
    }, 4500);
    return () => clearInterval(timer);
  }, [banners.length, promoWidth]);

  const openSalon = (salon: Salon) => {
    const id = String(salon.id || "").trim();
    if (!id) {
      setError("This salon is missing an ID. Please refresh and try again.");
      return;
    }
    router.push({
      pathname: "/salon-details/[id]" as never,
      params: {
        id,
        ...(hairstyle ? { hairstyle: String(hairstyle) } : {}),
        ...(salon.distanceKm != null ? { distanceKm: String(salon.distanceKm) } : {}),
      },
    });
  };
  const openBooking = () => router.push({ pathname: "/(tabs)/appointments", params: { booking: "1" } });
  const openBanner = (banner?: Banner) => {
    if (banner?.actionUrl?.startsWith("http")) {
      void Linking.openURL(banner.actionUrl);
    } else if (banner?.actionUrl) {
      router.push(banner.actionUrl as any);
    } else if (heroSalon) {
      openSalon(heroSalon);
    } else {
      setFiltersOpen(true);
    }
  };
  const toggleWishlist = async (salon: Salon) => {
    const saved = wishlistIds.includes(salon.id);
    setError("");
    setWishlistIds((current) => (saved ? current.filter((id) => id !== salon.id) : [...current, salon.id]));
    setWishlistSalons((current) => (saved ? current.filter((item) => item.id !== salon.id) : [salon, ...current]));
    try {
      await api(`/wishlist/${encodeURIComponent(salon.id)}`, { method: saved ? "DELETE" : "POST" });
    } catch (e) {
      setWishlistIds((current) => (saved ? [...current, salon.id] : current.filter((id) => id !== salon.id)));
      setWishlistSalons((current) => (saved ? [salon, ...current] : current.filter((item) => item.id !== salon.id)));
      setError(e instanceof Error ? e.message : "Unable to update your wishlist.");
    }
  };
  const clearFilters = () => {
    setSearch("");
    setCategory("All");
    setQuickFilter("all");
    setRadius(null);
    setRating(null);
    setPrice("any");
    setPricedOnly(false);
    setFiltersOpen(false);
  };
  const recenterOnUser = async () => {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        setError("Location permission is needed to center the map near you.");
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const next = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setCurrentLocation(next);
      await setUserLocation(next);
      void load();
    } catch {
      setError("We could not determine your current location.");
    }
  };

  const firstName = profile?.name?.trim().split(/\s+/)[0];

  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {/* Top Editorial Header */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <Pressable style={s.locationPill} onPress={() => void recenterOnUser()} accessibilityRole="button">
              <Ionicons name="location" size={14} color={colors.accentDark} />
              <Text style={s.locationText}>
                {currentLocation ? "Near you · 25 km" : "Set location"}
              </Text>
              <Ionicons name="chevron-down" size={13} color={colors.textSecondary} />
            </Pressable>
            <Text style={s.welcomeTitle} numberOfLines={1}>
              {firstName ? `Welcome, ${firstName}` : "Find your salon"}
            </Text>
            <Text style={s.welcomeSubtitle}>Curated hair, beauty & wellness studios</Text>
          </View>
          <AccountDrawer profile={profile} />
        </View>

        {hairstyle ? (
          <View style={s.hairstyleBanner}>
            <Ionicons name="sparkles" size={15} color={colors.accent} />
            <Text style={s.hairstyleBannerText} numberOfLines={1}>
              Booking for AI look: <Text style={s.hairstyleBannerStrong}>{hairstyle}</Text>
            </Text>
          </View>
        ) : null}

        {/* Search + Filter Trigger */}
        <View style={s.searchRow}>
          <View style={s.searchBox}>
            <Ionicons name="search-outline" size={19} color={colors.textMuted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search salons, services, areas..."
              placeholderTextColor={colors.textSubtle}
              style={s.searchInput}
              returnKeyType="search"
            />
            {search ? (
              <Pressable onPress={() => setSearch("")} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            style={[s.filterButton, activeFilterCount > 0 && s.filterButtonActive]}
            onPress={() => setFiltersOpen(true)}
            accessibilityLabel="Open salon filters"
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={activeFilterCount > 0 ? colors.accent : colors.primary}
            />
            {activeFilterCount > 0 ? (
              <View style={s.filterBadge}>
                <Text style={s.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Quick Filter Chips + View Switch */}
        <View style={s.controlsBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quickChipRow}>
            {(
              [
                ["all", "All", "apps-outline"],
                ["open-now", "Open now", "time-outline"],
                ["top-rated", "Top rated", "star-outline"],
                ["nearby", "Nearest", "navigate-outline"],
                ["offers", "Offers", "pricetag-outline"],
              ] as [QuickFilter, string, keyof typeof Ionicons.glyphMap][]
            ).map(([key, label, icon]) => {
              const active = quickFilter === key;
              return (
                <Pressable
                  key={key}
                  style={[s.quickChip, active && s.quickChipActive]}
                  onPress={() => setQuickFilter(key)}
                >
                  <Ionicons
                    name={icon}
                    size={13}
                    color={active ? colors.accent : colors.textSecondary}
                  />
                  <Text style={[s.quickChipText, active && s.quickChipTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[s.quickChip, pricedOnly && s.quickChipActive]}
              onPress={() => setPricedOnly((value) => !value)}
            >
              <Ionicons
                name="cash-outline"
                size={13}
                color={pricedOnly ? colors.accent : colors.textSecondary}
              />
              <Text style={[s.quickChipText, pricedOnly && s.quickChipTextActive]}>Clear pricing</Text>
            </Pressable>
          </ScrollView>
        </View>

        {/* View Mode Segmented Control + Result Count */}
        <View style={s.modeRow}>
          <Text style={s.modeCount}>
            {filteredSalons.length} {filteredSalons.length === 1 ? "salon" : "salons"} available
          </Text>
          <View style={s.viewToggle}>
            <Pressable
              style={[s.viewToggleButton, viewMode === "list" && s.viewToggleButtonActive]}
              onPress={() => setViewMode("list")}
            >
              <Ionicons name="list-outline" size={15} color={viewMode === "list" ? colors.textOnDark : colors.textSecondary} />
              <Text style={[s.viewToggleText, viewMode === "list" && s.viewToggleTextActive]}>List</Text>
            </Pressable>
            <Pressable
              style={[s.viewToggleButton, viewMode === "map" && s.viewToggleButtonActive]}
              onPress={() => setViewMode("map")}
            >
              <Ionicons name="map-outline" size={15} color={viewMode === "map" ? colors.textOnDark : colors.textSecondary} />
              <Text style={[s.viewToggleText, viewMode === "map" && s.viewToggleTextActive]}>Map</Text>
            </Pressable>
          </View>
        </View>

        {viewMode === "map" ? (
          <SalonMapView
            salons={filteredSalons}
            currentLocation={currentLocation}
            selectedSalonId={selectedSalonId}
            setSelectedSalonId={setSelectedSalonId}
            onRecenter={recenterOnUser}
            onOpenSalon={openSalon}
          />
        ) : (
          <>
            {/* Service Categories Strip (Always Accessible) */}
            {serviceCategories.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.serviceCarousel}>
                <Pressable
                  style={[s.serviceCard, category === "All" && s.serviceCardActive]}
                  onPress={() => setCategory("All")}
                >
                  <View style={[s.serviceIcon, category === "All" && s.serviceIconActive]}>
                    <Ionicons name="sparkles-outline" size={18} color={category === "All" ? colors.accent : colors.primary} />
                  </View>
                  <Text style={[s.serviceLabel, category === "All" && s.serviceLabelActive]} numberOfLines={1}>
                    All
                  </Text>
                </Pressable>
                {serviceCategories.map((item) => {
                  const active = category === item;
                  return (
                    <Pressable
                      key={item}
                      style={[s.serviceCard, active && s.serviceCardActive]}
                      onPress={() => setCategory(active ? "All" : item)}
                    >
                      <View style={[s.serviceIcon, active && s.serviceIconActive]}>
                        <Ionicons
                          name={categoryIcon(item)}
                          size={18}
                          color={active ? colors.accent : colors.primary}
                        />
                      </View>
                      <Text style={[s.serviceLabel, active && s.serviceLabelActive]} numberOfLines={1}>
                        {item}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Active Refinement Summary */}
            {hasRefinements ? (
              <View style={s.activeBar}>
                <Text style={s.activeBarText}>
                  Showing {filteredSalons.length} matching {filteredSalons.length === 1 ? "salon" : "salons"}
                </Text>
                <Pressable onPress={clearFilters} style={s.resetPill}>
                  <Text style={s.resetPillText}>Reset all</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Editorial Promotional Banners */}
            {!hasRefinements ? (
              <>
                <ScrollView
                  ref={bannerCarouselRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  snapToInterval={promoWidth + 12}
                  decelerationRate="fast"
                  contentContainerStyle={s.bannerCarousel}
                  onMomentumScrollEnd={(event) => {
                    const index = Math.round(event.nativeEvent.contentOffset.x / (promoWidth + 12));
                    const next = Math.max(0, Math.min(index, banners.length - 1));
                    activeBannerIndexRef.current = next;
                    setActiveBannerIndex(next);
                  }}
                >
                  {(banners.length ? banners : [undefined]).map((banner, index) => {
                    const bannerImage = banner?.imageUrl || null;
                    const bannerUri = bannerImage
                      ? bannerImage.startsWith("/")
                        ? API_URL + bannerImage
                        : bannerImage
                      : null;
                    const bannerSource = bannerUri
                      ? {
                          uri: bannerUri,
                          ...(bannerUri.startsWith(API_URL) && accessToken
                            ? { headers: { authorization: "Bearer " + accessToken } }
                            : {}),
                        }
                      : undefined;
                    return (
                      <Pressable
                        key={banner?.id || `fallback-banner-${index}`}
                        style={[s.promoBanner, { width: promoWidth }]}
                        onPress={() => openBanner(banner)}
                      >
                        {bannerSource ? (
                          <Image source={bannerSource} style={s.promoImage} resizeMode="cover" />
                        ) : null}
                        <View style={s.promoOverlay} />
                        <View style={s.promoContent}>
                          <Text style={s.promoEyebrow}>HALO CURATED</Text>
                          <Text style={s.promoTitle} numberOfLines={2}>
                            {banner?.title ||
                              (heroSalon ? "Your next salon moment starts here" : "Find your next salon")}
                          </Text>
                          <Text style={s.promoMessage} numberOfLines={2}>
                            {banner?.message ||
                              (heroSalon
                                ? "Discover curated stylists, transparent pricing, and effortless booking."
                                : "Explore salons and book a service that fits your style.")}
                          </Text>
                          <View style={s.promoCta}>
                            <Text style={s.promoCtaText}>{banner?.actionLabel || "Explore now"}</Text>
                            <Ionicons name="arrow-forward" size={13} color={colors.primary} />
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {banners.length > 1 ? (
                  <View style={s.bannerDots}>
                    {banners.map((banner, index) => (
                      <View key={banner.id} style={[s.bannerDot, index === activeBannerIndex && s.bannerDotActive]} />
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}

            {/* Quick Value Strip */}
            {!hasRefinements ? (
              <TrustStrip
                quickFilter={quickFilter}
                onTopRated={() => setQuickFilter(quickFilter === "top-rated" ? "all" : "top-rated")}
                onPrices={() => setPricedOnly((value) => !value)}
                pricedOnly={pricedOnly}
                onBooking={openBooking}
                onNearby={() => setQuickFilter(quickFilter === "nearby" ? "all" : "nearby")}
              />
            ) : null}

            {error ? <Text style={s.error}>{error}</Text> : null}

            {/* Loading Skeleton */}
            {loading && !salons.length ? (
              <View style={s.skeletonStack}>
                {[0, 1, 2].map((key) => (
                  <View key={key} style={s.skeletonCard}>
                    <View style={s.skeletonImage} />
                    <View style={s.skeletonBody}>
                      <View style={[s.skeletonLine, { width: "62%" }]} />
                      <View style={[s.skeletonLine, { width: "40%", marginTop: 8 }]} />
                      <View style={[s.skeletonLine, { width: "80%", marginTop: 10 }]} />
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Discovery Carousels when not filtering */}
            {!hasRefinements && wishlistSalons.length > 0 ? (
              <Section title="Saved salons" action={`${wishlistSalons.length} saved`}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cardRow}>
                  {wishlistSalons.map((salon) => (
                    <SalonCard
                      key={salon.id}
                      salon={salon}
                      accessToken={accessToken}
                      variant="featured"
                      isWishlisted={wishlistIds.includes(salon.id)}
                      onToggleWishlist={() => void toggleWishlist(salon)}
                      onPress={() => openSalon(salon)}
                    />
                  ))}
                </ScrollView>
              </Section>
            ) : null}

            {!hasRefinements && featured.length > 0 ? (
              <Section title="Recommended for you" action="View all" onAction={() => setQuickFilter("top-rated")}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cardRow}>
                  {featured.map((salon) => (
                    <SalonCard
                      key={salon.id}
                      salon={salon}
                      accessToken={accessToken}
                      variant="featured"
                      isWishlisted={wishlistIds.includes(salon.id)}
                      onToggleWishlist={() => void toggleWishlist(salon)}
                      onPress={() => openSalon(salon)}
                    />
                  ))}
                </ScrollView>
              </Section>
            ) : null}

            {!hasRefinements && offers.length > 0 ? (
              <Section title="Special offers" action="View all" onAction={() => setQuickFilter("offers")}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cardRow}>
                  {offers.map((salon) => (
                    <SalonCard
                      key={salon.id}
                      salon={salon}
                      accessToken={accessToken}
                      variant="featured"
                      isWishlisted={wishlistIds.includes(salon.id)}
                      onToggleWishlist={() => void toggleWishlist(salon)}
                      onPress={() => openSalon(salon)}
                    />
                  ))}
                </ScrollView>
              </Section>
            ) : null}

            {/* Vertical Full-Width Salon Feed (both Discovery & Filtered) */}
            {filteredSalons.length > 0 ? (
              <Section
                title={
                  hasRefinements
                    ? quickFilter === "top-rated"
                      ? "Top rated salons"
                      : quickFilter === "open-now"
                        ? "Open right now"
                        : quickFilter === "offers"
                          ? "Salons with offers"
                          : "Matching salons"
                    : "Explore nearby"
                }
                action={hasRefinements ? "Back to home" : `${nearby.length} salons`}
                onAction={hasRefinements ? clearFilters : undefined}
              >
                <View style={s.verticalFeed}>
                  {nearby.map((salon) => (
                    <SalonCard
                      key={salon.id}
                      salon={salon}
                      accessToken={accessToken}
                      variant="list"
                      isWishlisted={wishlistIds.includes(salon.id)}
                      onToggleWishlist={() => void toggleWishlist(salon)}
                      onPress={() => openSalon(salon)}
                    />
                  ))}
                </View>
              </Section>
            ) : null}

            {!loading && !filteredSalons.length ? (
              <View style={s.empty}>
                <View style={s.emptyIcon}>
                  <Ionicons name="search-outline" size={24} color={colors.accentDark} />
                </View>
                <Text style={s.emptyTitle}>No salons match your filters</Text>
                <Text style={s.emptyText}>Try broadening your search, radius, or price range.</Text>
                <Pressable style={s.clearButton} onPress={clearFilters}>
                  <Text style={s.clearText}>Clear filters</Text>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Bottom Sheet Filter Modal */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={s.modalRoot}>
          <Pressable style={s.modalScrim} onPress={() => setFiltersOpen(false)} />
          <View style={s.filterSheet}>
            <View style={s.sheetHandle} />
            <FilterPanel
              radius={radius}
              setRadius={setRadius}
              rating={rating}
              setRating={setRating}
              price={price}
              setPrice={setPrice}
              pricedOnly={pricedOnly}
              setPricedOnly={setPricedOnly}
              matchCount={filteredSalons.length}
              onClear={clearFilters}
              onCancel={() => setFiltersOpen(false)}
              onApply={() => setFiltersOpen(false)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction?: () => void;
  children: any;
}) {
  const isBackAction = action === "Back to home";
  return (
    <View style={s.section}>
      <View style={s.sectionHeader}>
        <Text style={s.sectionTitle}>{title}</Text>
        {onAction ? (
          <Pressable style={isBackAction ? s.backHomeButton : s.viewAllButton} onPress={onAction}>
            {isBackAction ? <Ionicons name="arrow-back" size={13} color={colors.primary} /> : null}
            <Text style={isBackAction ? s.backHomeText : s.viewAllText}>{action}</Text>
            {!isBackAction ? <Ionicons name="chevron-forward" size={13} color={colors.primary} /> : null}
          </Pressable>
        ) : (
          <Text style={s.resultCount}>{action}</Text>
        )}
      </View>
      {children}
    </View>
  );
}

function SalonMapView({
  salons,
  currentLocation,
  selectedSalonId,
  setSelectedSalonId,
  onRecenter,
  onOpenSalon,
}: {
  salons: Salon[];
  currentLocation: { latitude: number; longitude: number } | null;
  selectedSalonId: string | null;
  setSelectedSalonId: (value: string | null) => void;
  onRecenter: () => void;
  onOpenSalon: (salon: Salon) => void;
}) {
  const points = salons.flatMap((salon) =>
    salonBranches(salon)
      .filter((branch) => validCoordinate(branch.latitude, branch.longitude))
      .map((branch) => ({
        salon,
        branch,
        latitude: branch.latitude as number,
        longitude: branch.longitude as number,
      })),
  );
  const selectedSalon = salons.find((salon) => salon.id === selectedSalonId) || null;
  const center =
    currentLocation || (points[0] ? { latitude: points[0].latitude, longitude: points[0].longitude } : null);
  if (!points.length && !center) {
    return (
      <View style={s.mapEmpty}>
        <View style={s.emptyIcon}>
          <Ionicons name="map-outline" size={24} color={colors.accentDark} />
        </View>
        <Text style={s.mapEmptyTitle}>Map locations are not available yet</Text>
        <Text style={s.mapEmptyText}>
          Salon owners need to add branch coordinates before they appear on the map.
        </Text>
      </View>
    );
  }
  const selectedPrice = selectedSalon ? salonPrice(selectedSalon) : null;
  const selectedOpen = selectedSalon ? isOpenNow(selectedSalon) : null;
  return (
    <View style={s.mapPanel}>
      <View style={s.mapWrap}>
        <FreeMap
          height={420}
          points={points.map(({ salon, branch, latitude, longitude }) => ({
            id: salon.id,
            title: salon.name,
            description: branch.location || salon.location,
            latitude,
            longitude,
          }))}
          center={center}
          selectedId={selectedSalonId}
          onMarkerPress={setSelectedSalonId}
          onMapPress={() => setSelectedSalonId(null)}
        />
        <View style={s.mapTopOverlay}>
          <View style={s.mapCountPill}>
            <Ionicons name="business-outline" size={13} color={colors.accent} />
            <Text style={s.mapCountText}>
              {points.length} {points.length === 1 ? "location" : "locations"}
            </Text>
          </View>
          <Pressable style={s.mapLocationButton} onPress={onRecenter} accessibilityLabel="Center on my location">
            <Ionicons name="locate" size={18} color={colors.primary} />
          </Pressable>
        </View>
      </View>
      {selectedSalon ? (
        <View style={s.mapPreview}>
          <View style={s.mapPreviewCopy}>
            <View style={s.mapPreviewTopRow}>
              <Text style={s.mapPreviewTitle} numberOfLines={1}>
                {selectedSalon.name}
              </Text>
              {selectedOpen !== null ? (
                <Text style={[s.openPill, selectedOpen ? s.open : s.closed]}>
                  {selectedOpen ? "Open" : "Closed"}
                </Text>
              ) : null}
            </View>
            <Text style={s.mapPreviewAddress} numberOfLines={1}>
              {selectedSalon.location || "Location available"}
            </Text>
            <View style={s.mapPreviewMeta}>
              <Ionicons name="star" size={13} color={colors.accent} />
              <Text style={s.mapPreviewRating}>
                {selectedSalon.ratingAverage != null ? Number(selectedSalon.ratingAverage).toFixed(1) : "New"}
              </Text>
              {selectedSalon.distanceKm != null ? (
                <Text style={s.mapPreviewDistance}>· {Number(selectedSalon.distanceKm).toFixed(1)} km</Text>
              ) : null}
              {selectedPrice != null ? (
                <Text style={s.mapPreviewDistance}>· From ₹{selectedPrice.toLocaleString("en-IN")}</Text>
              ) : null}
            </View>
          </View>
          <View style={s.mapPreviewActions}>
            <Pressable style={s.mapPreviewButton} onPress={() => onOpenSalon(selectedSalon)}>
              <Text style={s.mapPreviewButtonText}>View</Text>
            </Pressable>
            <Pressable
              style={s.mapDirectionButton}
              accessibilityLabel="Get directions"
              onPress={() => {
                const coords = salonCoordinates(selectedSalon);
                if (!coords) return;
                void Linking.openURL(
                  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    `${coords.latitude},${coords.longitude}`,
                  )}&travelmode=driving`,
                );
              }}
            >
              <Ionicons name="navigate-outline" size={16} color={colors.accent} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={s.mapHint}>
          <Ionicons name="hand-left-outline" size={15} color={colors.accentDark} />
          <Text style={s.mapHintText}>Tap any pin to preview salon details and directions</Text>
        </View>
      )}
    </View>
  );
}

function TrustStrip({
  quickFilter,
  onTopRated,
  onPrices,
  pricedOnly,
  onBooking,
  onNearby,
}: {
  quickFilter: QuickFilter;
  onTopRated: () => void;
  onPrices: () => void;
  pricedOnly: boolean;
  onBooking: () => void;
  onNearby: () => void;
}) {
  const items = [
    { icon: "shield-checkmark-outline", label: "Top rated", onPress: onTopRated, active: quickFilter === "top-rated" },
    { icon: "pricetag-outline", label: pricedOnly ? "Priced only" : "Clear pricing", onPress: onPrices, active: pricedOnly },
    { icon: "calendar-outline", label: "Easy booking", onPress: onBooking, active: false },
    { icon: "location-outline", label: "Near you", onPress: onNearby, active: quickFilter === "nearby" },
  ];
  return (
    <View style={s.trustStrip}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          style={[s.trustItem, item.active && s.trustItemActive]}
          onPress={item.onPress}
          accessibilityRole="button"
        >
          <View style={[s.trustIconWrap, item.active && s.trustIconWrapActive]}>
            <Ionicons
              name={item.icon as keyof typeof Ionicons.glyphMap}
              size={18}
              color={item.active ? colors.accent : colors.primary}
            />
          </View>
          <Text style={[s.trustLabel, item.active && s.trustLabelActive]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function FilterPanel({
  radius,
  setRadius,
  rating,
  setRating,
  price,
  setPrice,
  pricedOnly,
  setPricedOnly,
  matchCount,
  onClear,
  onCancel,
  onApply,
}: {
  radius: number | null;
  setRadius: (value: number | null) => void;
  rating: number | null;
  setRating: (value: number | null) => void;
  price: PriceFilter;
  setPrice: (value: PriceFilter) => void;
  pricedOnly: boolean;
  setPricedOnly: (value: boolean) => void;
  matchCount: number;
  onClear: () => void;
  onCancel: () => void;
  onApply: () => void;
}) {
  return (
    <View style={s.filterPanel}>
      <View style={s.filterHeader}>
        <Text style={s.filterTitle}>Filter salons</Text>
        <View style={s.filterActions}>
          <Pressable onPress={onClear}>
            <Text style={s.filterReset}>Reset</Text>
          </Pressable>
          <Pressable onPress={onCancel} style={s.filterClose}>
            <Ionicons name="close" size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>
      <Text style={s.filterLabel}>Distance</Text>
      <OptionRow
        options={[
          [null, "Any"],
          [1, "< 1 km"],
          [5, "1–5 km"],
          [10, "5–10 km"],
        ]}
        value={radius}
        onChange={setRadius}
      />
      <Text style={s.filterLabel}>Minimum rating</Text>
      <OptionRow
        options={[
          [null, "Any"],
          [4, "4.0+"],
          [4.5, "4.5+"],
          [4.7, "4.7+"],
        ]}
        value={rating}
        onChange={setRating}
      />
      <Text style={s.filterLabel}>Starting price</Text>
      <View style={s.optionRow}>
        {(
          [
            ["any", "Any"],
            ["under-1000", "Under ₹1k"],
            ["1000-2000", "₹1k–₹2k"],
            ["2000-plus", "₹2k+"],
          ] as [PriceFilter, string][]
        ).map(([value, label]) => (
          <Pressable
            key={value}
            style={[s.option, price === value && s.optionActive]}
            onPress={() => setPrice(value)}
          >
            <Text style={[s.optionText, price === value && s.optionTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        style={[s.pricedToggle, pricedOnly && s.pricedToggleActive]}
        onPress={() => setPricedOnly(!pricedOnly)}
      >
        <Ionicons
          name={pricedOnly ? "checkbox" : "square-outline"}
          size={19}
          color={pricedOnly ? colors.primary : colors.textMuted}
        />
        <Text style={s.pricedToggleText}>Only show salons with published prices</Text>
      </Pressable>
      <Pressable style={s.applyButton} onPress={onApply}>
        <Text style={s.applyButtonText}>
          Show {matchCount} {matchCount === 1 ? "salon" : "salons"}
        </Text>
      </Pressable>
    </View>
  );
}

function OptionRow({
  options,
  value,
  onChange,
}: {
  options: [number | null, string][];
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  return (
    <View style={s.optionRow}>
      {options.map(([option, label]) => (
        <Pressable
          key={label}
          style={[s.option, value === option && s.optionActive]}
          onPress={() => onChange(option)}
        >
          <Text style={[s.optionText, value === option && s.optionTextActive]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function SalonCard({
  salon,
  accessToken,
  onPress,
  onToggleWishlist,
  isWishlisted = false,
  variant = "list",
}: {
  salon: Salon;
  accessToken: string | null;
  onPress: () => void;
  onToggleWishlist?: () => void;
  isWishlisted?: boolean;
  variant?: "featured" | "list";
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = salonImage(salon);
  const offer = salonOffer(salon);
  const price = salonPrice(salon);
  const details = activeDetails(salon);
  const isOpen = isOpenNow(salon);
  const imageUri = image ? (image.startsWith("/") ? `${API_URL}${image}` : image) : null;
  const imageSource = imageUri
    ? {
        uri: imageUri,
        headers: imageUri.startsWith(API_URL) && accessToken ? { authorization: `Bearer ${accessToken}` } : undefined,
      }
    : undefined;
  const ratingValue = Number(salon.ratingAverage);
  const hasRating = Number.isFinite(ratingValue);
  const distanceValue = Number(salon.distanceKm);
  const servicePreview = (details.length ? details.map((item) => item.name) : salonServices(salon)).slice(0, 3);
  const isFeatured = variant === "featured";

  return (
    <Pressable style={[s.salonCard, isFeatured && s.featuredCard]} onPress={onPress}>
      <View style={[s.imageWrap, isFeatured ? s.featuredImageWrap : s.listImageWrap]}>
        {imageSource && !imageFailed ? (
          <Image source={imageSource} style={s.salonImage} resizeMode="cover" onError={() => setImageFailed(true)} />
        ) : (
          <View style={s.imagePlaceholder}>
            <View style={s.placeholderMark}>
              <Text style={s.placeholderMarkText}>{salon.name.charAt(0).toUpperCase()}</Text>
            </View>
            <Text style={s.placeholderText}>Halo Studio</Text>
          </View>
        )}
        <View style={s.imageTopBar}>
          {isOpen !== null ? (
            <View style={[s.openBadge, isOpen ? s.openBadgeOn : s.openBadgeOff]}>
              <View style={[s.openDot, { backgroundColor: isOpen ? colors.success : colors.danger }]} />
              <Text style={[s.openBadgeText, { color: isOpen ? colors.success : colors.danger }]}>
                {isOpen ? "Open" : "Closed"}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {onToggleWishlist ? (
            <Pressable
              style={s.favoriteOverlayBtn}
              onPress={(event) => {
                event.stopPropagation();
                onToggleWishlist();
              }}
              accessibilityRole="button"
              accessibilityLabel={isWishlisted ? `Remove ${salon.name} from wishlist` : `Save ${salon.name} to wishlist`}
            >
              <Ionicons
                name={isWishlisted ? "heart" : "heart-outline"}
                size={18}
                color={isWishlisted ? colors.danger : colors.primary}
              />
            </Pressable>
          ) : null}
        </View>
        {offer ? (
          <View style={s.offerBadge}>
            <Text style={s.offerText}>{offer}</Text>
          </View>
        ) : null}
      </View>

      <View style={s.cardBody}>
        <View style={s.cardTitleRow}>
          <Text style={s.salonName} numberOfLines={1}>
            {salon.name}
          </Text>
          <View style={s.ratingBadge}>
            <Ionicons name="star" size={12} color={colors.accent} />
            <Text style={s.ratingValue}>{hasRating ? ratingValue.toFixed(1) : "New"}</Text>
            {hasRating && Number(salon.ratingCount) > 0 ? (
              <Text style={s.reviewCount}>({Number(salon.ratingCount)})</Text>
            ) : null}
          </View>
        </View>

        <View style={s.metaRow}>
          <Ionicons name="location-outline" size={13} color={colors.accentDark} />
          <Text style={s.metaText} numberOfLines={1}>
            {Number.isFinite(distanceValue)
              ? `${distanceValue.toFixed(1)} km away${salon.location ? ` · ${salon.location}` : ""}`
              : salon.location || "Location available"}
          </Text>
        </View>

        {servicePreview.length ? (
          <View style={s.serviceTagRow}>
            {servicePreview.slice(0, isFeatured ? 2 : 3).map((item) => (
              <View key={item} style={s.serviceTag}>
                <Text style={s.serviceTagText} numberOfLines={1}>
                  {item}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={s.services}>Services coming soon</Text>
        )}

        <View style={s.bottomRow}>
          <View>
            <Text style={s.priceLabel}>{price != null ? "Starting from" : "Pricing"}</Text>
            <Text style={price != null ? s.price : s.priceMuted}>
              {price != null ? `₹${price.toLocaleString("en-IN")}` : "On request"}
            </Text>
          </View>
          <Pressable
            style={s.bookButton}
            onPress={(event) => {
              event.stopPropagation();
              onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={`View ${salon.name}`}
          >
            <Text style={s.bookText}>View & book</Text>
            <Ionicons name="arrow-forward" size={13} color={colors.accent} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 16, paddingBottom: 34 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingTop: 10,
    paddingBottom: 14,
    gap: 12,
  },
  headerLeft: { flex: 1, minWidth: 0 },
  locationPill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 8,
  },
  locationText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  welcomeTitle: {
    color: colors.text,
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  welcomeSubtitle: { color: colors.textMuted, fontSize: 13, marginTop: 3 },
  hairstyleBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  hairstyleBannerText: { color: colors.textMutedOnDark, fontSize: 12, flex: 1 },
  hairstyleBannerStrong: { color: colors.accent, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  searchBox: {
    flex: 1,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    ...shadows.card,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingHorizontal: 10 },
  filterButton: {
    width: 50,
    height: 50,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    ...shadows.card,
  },
  filterButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterBadgeText: { color: colors.primary, fontSize: 10, fontWeight: "800" },
  controlsBar: { marginTop: 12 },
  quickChipRow: { gap: 8, paddingRight: 16 },
  quickChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  quickChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  quickChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
  quickChipTextActive: { color: colors.textOnDark },
  modeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 4,
  },
  modeCount: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  viewToggle: {
    flexDirection: "row",
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.border,
  },
  viewToggleButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  viewToggleButtonActive: { backgroundColor: colors.primary },
  viewToggleText: { color: colors.textSecondary, fontSize: 11, fontWeight: "700" },
  viewToggleTextActive: { color: colors.textOnDark },
  serviceCarousel: { flexDirection: "row", gap: 8, paddingVertical: 12, paddingRight: 16 },
  serviceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 6,
    paddingRight: 13,
    paddingVertical: 6,
  },
  serviceCardActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  serviceIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceIconActive: { backgroundColor: "rgba(200,162,106,0.2)" },
  serviceLabel: { color: colors.text, fontSize: 12, fontWeight: "700" },
  serviceLabelActive: { color: colors.textOnDark },
  activeBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginTop: 4,
    marginBottom: 6,
  },
  activeBarText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  resetPill: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  resetPillText: { color: colors.textOnDark, fontSize: 11, fontWeight: "700" },
  bannerCarousel: { gap: 12, paddingTop: 4 },
  promoBanner: {
    height: 196,
    borderRadius: radius.xl,
    overflow: "hidden",
    backgroundColor: colors.primary,
    position: "relative",
    ...shadows.elevated,
  },
  promoImage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, width: "100%", height: "100%" },
  promoOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(24,24,27,0.58)",
  },
  promoContent: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
  },
  promoEyebrow: { color: colors.accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  promoTitle: { color: colors.textOnDark, fontSize: 21, lineHeight: 26, fontWeight: "800", marginTop: 4 },
  promoMessage: { color: colors.textMutedOnDark, fontSize: 12, lineHeight: 17, marginTop: 5 },
  promoCta: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginTop: 12,
  },
  promoCtaText: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  bannerDots: { flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 10 },
  bannerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  bannerDotActive: { backgroundColor: colors.primary, width: 18 },
  trustStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 6,
    marginTop: 18,
    ...shadows.card,
  },
  trustItem: { width: "25%", alignItems: "center", gap: 6, paddingVertical: 4, borderRadius: radius.md },
  trustItemActive: { backgroundColor: colors.accentSoft },
  trustIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  trustIconWrapActive: { backgroundColor: colors.primary },
  trustLabel: { color: colors.textSecondary, fontSize: 10, fontWeight: "700", textAlign: "center" },
  trustLabelActive: { color: colors.primary, fontWeight: "800" },
  section: { marginTop: 22 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: { color: colors.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  backHomeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  backHomeText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  viewAllText: { color: colors.primary, fontSize: 11, fontWeight: "700" },
  resultCount: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  cardRow: { gap: 12, paddingRight: 16 },
  verticalFeed: { gap: 14 },
  salonCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  featuredCard: { width: 264 },
  imageWrap: { backgroundColor: colors.secondary, position: "relative" },
  featuredImageWrap: { height: 144 },
  listImageWrap: { height: 172 },
  salonImage: { width: "100%", height: "100%" },
  imagePlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  placeholderMark: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(200,162,106,0.18)",
    borderWidth: 1,
    borderColor: "rgba(200,162,106,0.4)",
    alignItems: "center",
    justifyContent: "center",
  },
  placeholderMarkText: { color: colors.accent, fontSize: 20, fontWeight: "800" },
  placeholderText: { color: colors.textMutedOnDark, fontSize: 11, fontWeight: "700", marginTop: 6, letterSpacing: 1 },
  imageTopBar: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  openBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  openBadgeOn: { backgroundColor: "rgba(255,255,255,0.94)" },
  openBadgeOff: { backgroundColor: "rgba(255,255,255,0.94)" },
  openDot: { width: 6, height: 6, borderRadius: 3 },
  openBadgeText: { fontSize: 10, fontWeight: "800" },
  favoriteOverlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
  },
  offerBadge: {
    position: "absolute",
    bottom: 10,
    left: 10,
    backgroundColor: colors.primary,
    borderWidth: 1,
    borderColor: "rgba(200,162,106,0.5)",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  offerText: { color: colors.accent, fontSize: 10, fontWeight: "800" },
  cardBody: { padding: 14 },
  cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  salonName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "800" },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ratingValue: { color: colors.text, fontSize: 12, fontWeight: "800" },
  reviewCount: { color: colors.textMuted, fontSize: 11 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 },
  metaText: { flex: 1, color: colors.textMuted, fontSize: 12 },
  serviceTagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  serviceTag: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.xs,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 130,
  },
  serviceTagText: { color: colors.textSecondary, fontSize: 11, fontWeight: "600" },
  services: { color: colors.textMuted, fontSize: 12, marginTop: 8 },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  priceLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  price: { color: colors.text, fontSize: 15, fontWeight: "800", marginTop: 2 },
  priceMuted: { color: colors.textMuted, fontSize: 12, fontWeight: "600", marginTop: 2 },
  bookButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 38,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 15,
  },
  bookText: { color: colors.textOnDark, fontSize: 12, fontWeight: "700" },
  // Map view
  mapPanel: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    marginTop: 10,
    ...shadows.card,
  },
  mapWrap: { height: 420, borderRadius: radius.lg, overflow: "hidden", position: "relative" },
  mapTopOverlay: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mapCountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mapCountText: { color: colors.textOnDark, fontSize: 11, fontWeight: "700" },
  mapLocationButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  mapPreview: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingTop: 12,
    paddingHorizontal: 4,
    paddingBottom: 2,
  },
  mapPreviewCopy: { flex: 1, minWidth: 0 },
  mapPreviewTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  mapPreviewTitle: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "800" },
  openPill: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, fontSize: 10, fontWeight: "800" },
  open: { color: colors.success, backgroundColor: colors.successBg },
  closed: { color: colors.danger, backgroundColor: colors.dangerBg },
  mapPreviewAddress: { color: colors.textMuted, fontSize: 12, marginTop: 3 },
  mapPreviewMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  mapPreviewRating: { color: colors.text, fontSize: 12, fontWeight: "800" },
  mapPreviewDistance: { color: colors.textMuted, fontSize: 11 },
  mapPreviewActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  mapPreviewButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  mapPreviewButtonText: { color: colors.textOnDark, fontSize: 12, fontWeight: "700" },
  mapDirectionButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  mapHint: { flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12, paddingHorizontal: 4 },
  mapHintText: { color: colors.textMuted, fontSize: 12 },
  mapEmpty: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 28,
    marginTop: 12,
  },
  mapEmptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", marginTop: 4 },
  mapEmptyText: { color: colors.textMuted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 6 },
  // Filter modal
  modalRoot: { flex: 1, justifyContent: "flex-end" },
  modalScrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(24,24,27,0.48)" },
  filterSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 30,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: "center",
    marginBottom: 12,
  },
  filterPanel: {},
  filterHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  filterTitle: { color: colors.text, fontSize: 20, fontWeight: "800" },
  filterActions: { flexDirection: "row", alignItems: "center", gap: 14 },
  filterReset: { color: colors.accentDark, fontSize: 13, fontWeight: "700" },
  filterClose: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  filterLabel: { color: colors.text, fontSize: 12, fontWeight: "700", marginTop: 18, marginBottom: 8 },
  optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: colors.background,
  },
  optionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { color: colors.textSecondary, fontSize: 12, fontWeight: "700" },
  optionTextActive: { color: colors.textOnDark },
  pricedToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 18,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  pricedToggleActive: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  pricedToggleText: { color: colors.text, fontSize: 13, fontWeight: "600", flex: 1 },
  applyButton: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    minHeight: 52,
    marginTop: 22,
  },
  applyButtonText: { color: colors.textOnDark, fontSize: 14, fontWeight: "800" },
  // Empty / skeleton / error
  skeletonStack: { gap: 14, marginTop: 16 },
  skeletonCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  skeletonImage: { height: 140, backgroundColor: colors.secondary },
  skeletonBody: { padding: 14 },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: colors.secondary },
  empty: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 28,
    alignItems: "center",
    marginTop: 20,
  },
  emptyIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: "800" },
  emptyText: { color: colors.textMuted, fontSize: 13, marginTop: 6, textAlign: "center" },
  clearButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 16,
  },
  clearText: { color: colors.textOnDark, fontWeight: "700", fontSize: 12 },
  error: { color: colors.danger, marginTop: 12, fontSize: 13 },
});
