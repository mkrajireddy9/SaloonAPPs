import { colors as palette, displayFace } from "../../src/theme";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../../src/api";
import { useToast } from "../../src/components/ToastProvider";
import { SafeAreaView } from "react-native-safe-area-context";

type Appointment = {
  id: string;
  service: string;
  date: string;
  time: string;
  stylist?: string;
  status: string;
};
type Branch = {
  id: string;
  name: string;
  location?: string;
  services?: string[];
  stylists?: string[];
};
type Salon = {
  id: string;
  name: string;
  location?: string;
  services: string[];
  stylists: string[];
  branches?: Branch[];
};
type Selector = "salon" | "branch" | "service" | "stylist" | null;
type BookingField = "salon" | "branch" | "service" | "stylist" | "date" | "time" | "phone";
type AppointmentFilter = "all" | "upcoming" | "completed" | "rejected";
function normalizeSalon(raw: any): Salon {
  const services = Array.isArray(raw.services) && raw.services.length
    ? raw.services
    : (raw.serviceDetails || []).map((item: { name?: string }) => item.name).filter(Boolean);
  const stylists = Array.isArray(raw.stylists) ? raw.stylists : [];
  const branches = Array.isArray(raw.branches) && raw.branches.length
    ? raw.branches.map((branch: Branch) => ({
        ...branch,
        services: branch.services?.length ? branch.services : services,
        stylists: branch.stylists?.length ? branch.stylists : stylists,
      }))
    : [{ id: "main", name: raw.name || "Main branch", location: raw.location, services, stylists }];
  return { ...raw, services, stylists, branches };
}
function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), index - mondayOffset + 1),
  );
}
function dateValue(value: Date) {
  return value.toISOString().slice(0, 10);
}
function isUpcomingAppointment(item: Appointment) {
  if (!item.date) return true;
  const appointmentDate = new Date(`${item.date}T00:00:00`);
  if (Number.isNaN(appointmentDate.getTime())) return true;

  const today = new Date();
  const appointmentDay = new Date(
    appointmentDate.getFullYear(),
    appointmentDate.getMonth(),
    appointmentDate.getDate(),
  );
  const todayDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (appointmentDay.getTime() !== todayDay.getTime()) {
    return appointmentDay > todayDay;
  }

  const match = item.time?.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return true;
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hours += 12;
  const appointmentMinutes = hours * 60 + Number(match[2]);
  return appointmentMinutes >= today.getHours() * 60 + today.getMinutes();
}
function appointmentGroup(item: Appointment): Exclude<AppointmentFilter, "all"> {
  const status = item.status.trim().toLowerCase();
  if (status === "cancelled" || status === "rejected") return "rejected";
  if (status === "completed" || !isUpcomingAppointment(item)) return "completed";
  return "upcoming";
}
function AppointmentCard({
  item,
  onChanged,
}: {
  item: Appointment;
  onChanged: () => void;
}) {
  const { showToast } = useToast();
  const [date, setDate] = useState(item.date);
  const [time, setTime] = useState(item.time);
  const [busy, setBusy] = useState(false);
  const status = item.status.trim().toLowerCase();
  const group = appointmentGroup(item);
  const canEdit = group === "upcoming";
  const update = async (path: string, body?: object) => {
    setBusy(true);
    try {
      await api(`/appointments/${item.id}/${path}`, {
        method: "PATCH",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      showToast({ type: "success", message: path === "cancel" ? "Appointment cancelled." : "Appointment rescheduled." });
      onChanged();
    } catch (e) {
      showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to update appointment." });
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={[s.card, !canEdit && s.readOnlyCard]}>
      <View style={s.appointmentTop}>
        <View style={s.appointmentIcon}><Ionicons name="calendar-outline" size={20} color={palette.accentDark} /></View>
        <View style={s.appointmentIdentity}>
          <Text style={s.cardTitle} numberOfLines={1}>{item.service}</Text>
          <Text style={s.muted}>Salon appointment</Text>
        </View>
        <View style={[s.statusBadge, !canEdit && s.readOnlyStatusBadge]}><Text style={[s.statusBadgeText, !canEdit && s.readOnlyStatusText]}>{item.status}</Text></View>
      </View>
      <View style={s.appointmentDetails}>
        <View style={s.detailItem}><Ionicons name="calendar-clear-outline" size={14} color={palette.accentDark} /><Text style={s.detailText}>{item.date}</Text></View>
        <View style={s.detailItem}><Ionicons name="time-outline" size={14} color={palette.accentDark} /><Text style={s.detailText}>{item.time}</Text></View>
        <View style={s.detailItem}><Ionicons name="person-outline" size={14} color={palette.accentDark} /><Text style={s.detailText}>{item.stylist || "Stylist to be confirmed"}</Text></View>
      </View>
      {canEdit ? (
        <>
          <View style={s.row}>
            <TextInput
              value={date}
              onChangeText={setDate}
              style={s.smallInput}
              placeholder="Enter date (YYYY-MM-DD)"
              placeholderTextColor={palette.textSubtle}
            />
            <TextInput
              value={time}
              onChangeText={setTime}
              style={s.smallInput}
              placeholder="Enter preferred time"
              placeholderTextColor={palette.textSubtle}
            />
          </View>
          <View style={s.row}>
            <Pressable
              disabled={busy}
              style={s.reschedulePill}
              onPress={() => void update("reschedule", { date, time })}
            >
              <Text style={s.rescheduleText}>Reschedule</Text>
            </Pressable>
            <Pressable disabled={busy} style={s.cancelPill} onPress={() => void update("cancel")}>
              <Text style={s.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={s.readOnlyText}>
          {status === "cancelled" ? "Cancelled appointment" : "Past appointment · View only"}
        </Text>
      )}
    </View>
  );
}
export default function Appointments() {
  const { showToast } = useToast();
  const { focusBooking,salonId, booking, hairstyle, service: requestedService } = useLocalSearchParams<{ focusBooking?:string;
    salonId?: string;
    booking?: string;
    hairstyle?: string;
    service?: string;
  }>();
  const [items, setItems] = useState<Appointment[]>([]);
  const [salons, setSalons] = useState<Salon[]>([]);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [appointmentFilter, setAppointmentFilter] = useState<AppointmentFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSalon, setSelectedSalon] = useState<Salon | null>(null);
  const [openSelector, setOpenSelector] = useState<Selector>(null);
  const [branchId, setBranchId] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [stylist, setStylist] = useState("");
  const [date, setDate] = useState(() => {
    const value = new Date(Date.now() + 7 * 86400000);
    return value.toISOString().slice(0, 10);
  });
  const [month, setMonth] = useState(() => {
    const value = new Date(Date.now() + 7 * 86400000);
    return new Date(value.getFullYear(), value.getMonth(), 1);
  });
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BookingField, boolean>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    setLoading(true);
    try {
      setItems(await api<Appointment[]>("/appointments"));
      setError("");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to load appointments.";
      setError(message);
      showToast({ type: "error", message: "Unable to load appointments. Please try again." });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
    api<any[]>("/salon/directory")
      .then(async (result) => {
        const directory = result.map(normalizeSalon);
        if (salonId) {
          const selected = await api<any>(`/salon/${encodeURIComponent(salonId)}`);
          return [normalizeSalon(selected)];
        }
        const hasBookingCatalog = directory.some(
          (item) =>
            item.services.length ||
            item.stylists.length ||
            item.branches?.some(
              (branch) => branch.services?.length || branch.stylists?.length,
            ),
        );
        if (directory.length && hasBookingCatalog) return directory;
        const ownSalon = await api<any>("/salon");
        return [normalizeSalon(ownSalon)];
      })
      .then((result) => {
        setSalons(result);
        const first = result[0];
        if (first) {
          setSelectedSalon(first);
          setBranchId(first.branches?.[0]?.id || "main");
          setSelectedServices(
            requestedService && first.services.includes(requestedService)
              ? [requestedService]
              : first.services[0]
                ? [first.services[0]]
                : [],
          );
          setStylist(first.stylists[0] || "");
        }
      })
      .catch(() => setSalons([]));
    api<{ phone?: string }>("/customers/me")
      .then((profile) => setPhone((profile.phone || "").replace(/\D/g, "").slice(-10)))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!salonId || !salons.length) return;
    const target = salons.find((item) => item.id === salonId);
    if (!target) return;
    setSelectedSalon(target);
    setBranchId(target.branches?.[0]?.id || "main");
    setSelectedServices(
      requestedService && target.services.includes(requestedService)
        ? [requestedService]
        : target.services[0]
          ? [target.services[0]]
          : [],
    );
    setStylist(target.stylists[0] || "");
    if (booking === "1") setBookingOpen(true);
  }, [salonId, booking, salons, requestedService]);
  useEffect(() => {
    if (hairstyle) setNotes(`AI hairstyle request: ${hairstyle}`);
  }, [hairstyle]);
  const service = selectedServices.join(", ");
  useEffect(()=>{if(focusBooking){setAppointmentFilter("all");setBookingOpen(false)}},[focusBooking]);
  const query = searchQuery.trim().toLowerCase();
  const baseItems = focusBooking&&items.some(i=>i.id===focusBooking)?[...items].sort((a,b)=>Number(b.id===focusBooking)-Number(a.id===focusBooking)):appointmentFilter === "all"
    ? items
    : items.filter((item) => appointmentGroup(item) === appointmentFilter);
  const filteredItems = query
    ? baseItems.filter((item) =>
        [item.service, item.stylist, item.date, item.time, item.status, (item as Appointment & { guestName?: string }).guestName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
    : baseItems;
  useEffect(() => {
    if (!selectedSalon || !service || !stylist || !date) return;
    api<string[]>(
      `/appointments/slots?date=${encodeURIComponent(date)}&salonId=${encodeURIComponent(selectedSalon.id)}&branchId=${encodeURIComponent(branchId)}&stylist=${encodeURIComponent(stylist)}&service=${encodeURIComponent(service)}`,
    )
      .then((result) => {
        setSlots(result);
        setTime((current) => (result.includes(current) ? current : result[0] || ""));
      })
      .catch(() => {
        setSlots([]);
        setTime("");
      });
  }, [selectedSalon, branchId, service, stylist, date]);
  const submitBooking = async () => {
    const phoneDigits = phone.replace(/\D/g, "");
    if (!selectedSalon || !branchId || !service || !stylist || !date || !time || !/^[6-9]\d{9}$/.test(phoneDigits)) {
      setFieldErrors({
        salon: !selectedSalon,
        branch: !branchId,
        service: !service,
        stylist: !stylist,
        date: !date,
        time: !time,
        phone: !/^[6-9]\d{9}$/.test(phoneDigits),
      });
      if (!/^[6-9]\d{9}$/.test(phoneDigits)) setPhoneError("Enter a valid 10-digit mobile number.");
      showToast({ type: "warning", message: "Please complete the highlighted fields." });
      return;
    }
    setFieldErrors({});
    setPhoneError("");
    setBookingBusy(true);
    try {
      await api("/appointments", {
        method: "POST",
        body: JSON.stringify({
          salonId: selectedSalon.id,
          branchId,
          service,
          stylist,
          date,
          time,
          notes,
          guestPhone: `+91${phoneDigits}`,
        }),
      });
      showToast({ type: "success", message: "Appointment request sent to the salon." });
      setNotes("");
      setSelectedSalon(null);
      setBranchId("");
      setSelectedServices([]);
      setStylist("");
      setPhone("");
      setFieldErrors({});
      setDate("");
      setMonth(new Date());
      setTime("");
      setSlots([]);
      setOpenSelector(null);
      setBookingOpen(false);
      await load();
    } catch (e) {
      showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to request appointment." });
    } finally {
      setBookingBusy(false);
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
      >
        <View style={s.headingRow}>
          <View style={s.headingCopy}>
            <Text style={s.eyebrow}>{bookingOpen ? "NEW APPOINTMENT" : "YOUR SCHEDULE"}</Text>
            <Text style={s.title}>{bookingOpen ? "Book a visit" : "My bookings"}</Text>
            <Text style={s.subtitle}>
              {bookingOpen ? "Choose a service and request a time." : "Track requests and upcoming visits."}
            </Text>
          </View>
          <Pressable
            style={s.topBookButton}
            onPress={() => setBookingOpen((current) => !current)}
          >
            <Ionicons name={bookingOpen ? "arrow-back" : "add"} size={16} color={palette.surface} />
            <Text style={s.topBookText}>{bookingOpen ? "Back" : "Book"}</Text>
          </Pressable>
        </View>
        {bookingOpen ? (
          <View style={s.bookingCard}>
            <View style={s.bookingHeader}>
              <View>
                <Text style={s.formTitle}>Book appointment</Text>
                <Text style={s.formSubtitle}>Choose a time that works for you.</Text>
              </View>
              <View style={s.bookingHeaderIcon}><Ionicons name="calendar-outline" size={21} color={palette.accentDark} /></View>
            </View>
            <Text style={s.label}>Salon</Text>
            <Pressable style={[s.selectField, fieldErrors.salon && s.fieldError]} onPress={() => setOpenSelector(openSelector === "salon" ? null : "salon")}>
              <Text style={s.choiceText}>{selectedSalon?.name || "Choose a salon"}</Text>
              <Ionicons name={openSelector === "salon" ? "chevron-up" : "chevron-down"} size={17} color={palette.accentDark} />
            </Pressable>
            {openSelector === "salon" ? <View style={s.selectMenu}>{salons.map((salon) => <Pressable key={salon.id} style={[s.selectOption, selectedSalon?.id === salon.id && s.selected]} onPress={() => { setSelectedSalon(salon); setBranchId(salon.branches?.[0]?.id || "main"); setSelectedServices(salon.services[0] ? [salon.services[0]] : []); setStylist(salon.stylists[0] || ""); setOpenSelector(null); }}><Text style={s.choiceText}>{salon.name}</Text>{salon.location ? <Text style={s.muted}>{salon.location}</Text> : null}</Pressable>)}</View> : null}
            <Text style={s.label}>Branch</Text>
            <Pressable style={[s.selectField, fieldErrors.branch && s.fieldError]} onPress={() => setOpenSelector(openSelector === "branch" ? null : "branch")}>
              <View style={s.selectCopy}><Text style={s.choiceText}>{selectedSalon?.branches?.find((item) => item.id === branchId)?.name || "Choose a branch"}</Text><Text style={s.muted}>{selectedSalon?.branches?.find((item) => item.id === branchId)?.location || "Select a salon branch"}</Text></View>
              <Ionicons name={openSelector === "branch" ? "chevron-up" : "chevron-down"} size={17} color={palette.accentDark} />
            </Pressable>
            {openSelector === "branch" ? <View style={s.selectMenu}>{(selectedSalon?.branches || []).map((item) => <Pressable key={item.id} style={[s.selectOption, branchId === item.id && s.selected]} onPress={() => { setBranchId(item.id); setOpenSelector(null); }}><Text style={s.choiceText}>{item.name}</Text><Text style={s.muted}>{item.location}</Text></Pressable>)}</View> : null}
            <Text style={s.label}>Service</Text>
            <Pressable style={[s.selectField, fieldErrors.service && s.fieldError]} onPress={() => setOpenSelector(openSelector === "service" ? null : "service")}>
              <Text style={s.choiceText}>{selectedServices.join(", ") || "Choose a service"}</Text>
              <Ionicons name={openSelector === "service" ? "chevron-up" : "chevron-down"} size={17} color={palette.accentDark} />
            </Pressable>
            {openSelector === "service" ? <View style={s.selectMenu}>{(selectedSalon?.services || []).map((item) => <Pressable key={item} style={[s.selectOption, selectedServices.includes(item) && s.selected]} onPress={() => { setSelectedServices([item]); setOpenSelector(null); }}><Text style={s.choiceText}>{item}</Text></Pressable>)}</View> : null}
            <Text style={s.label}>Preferred stylist</Text>
            <Pressable style={[s.selectField, fieldErrors.stylist && s.fieldError]} onPress={() => setOpenSelector(openSelector === "stylist" ? null : "stylist")}>
              <Text style={s.choiceText}>{stylist || "Choose a stylist"}</Text>
              <Ionicons name={openSelector === "stylist" ? "chevron-up" : "chevron-down"} size={17} color={palette.accentDark} />
            </Pressable>
            {openSelector === "stylist" ? <View style={s.selectMenu}>{(selectedSalon?.stylists || []).map((item) => <Pressable key={item} style={[s.selectOption, stylist === item && s.selected]} onPress={() => { setStylist(item); setOpenSelector(null); }}><Text style={s.choiceText}>{item}</Text></Pressable>)}</View> : null}
            <Text style={s.label}>Select date</Text>
            <View style={[s.calendarPanel, fieldErrors.date && s.fieldError]}>
              <View style={s.calendarHeader}>
                <Pressable
                  style={s.monthButton}
                  onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                >
                  <Text style={s.monthButtonText}>‹</Text>
                </Pressable>
                <Text style={s.monthTitle}>{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</Text>
                <Pressable
                  style={s.monthButton}
                  onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                >
                  <Text style={s.monthButtonText}>›</Text>
                </Pressable>
              </View>
              <View style={s.weekdays}>
                {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <Text key={day} style={s.weekday}>{day}</Text>)}
              </View>
              <View style={s.calendarGrid}>
                {calendarDays(month).map((item) => {
                  const value = dateValue(item);
                  const outside = item.getMonth() !== month.getMonth();
                  const past = value < dateValue(new Date());
                  return (
                    <Pressable
                      key={value}
                      disabled={outside || past}
                      style={[s.calendarDay, outside && s.outsideDay, date === value && s.selectedDay]}
                      onPress={() => {
                        setDate(value);
                        setMonth(new Date(item.getFullYear(), item.getMonth(), 1));
                      }}
                    >
                      <Text style={[s.calendarDayText, outside && s.outsideDayText, date === value && s.selectedDayText]}>{item.getDate()}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Text style={s.label}>Available slots</Text>
            <View style={[s.timeChoices, fieldErrors.time && s.fieldError]}>
              {slots.map((item) => (
                <Pressable key={item} style={[s.timeChoice, time === item && s.selectedTimeChoice]} onPress={() => setTime(item)}>
                  <Text style={[s.choiceText, time === item && s.selectedTimeChoiceText]}>{item}</Text>
                </Pressable>
              ))}
              {date && !slots.length ? <Text style={s.muted}>No slots available for this date.</Text> : null}
            </View>
            <Text style={s.label}>Mobile number (10 digits)</Text>
            <TextInput
              value={phone}
              onChangeText={(value) => {
                setPhone(value);
                setPhoneError("");
                setFieldErrors((current) => ({ ...current, phone: false }));
              }}
              style={[s.input, (phoneError || fieldErrors.phone) ? s.inputError : null]}
              placeholder="Enter 10-digit mobile number"
              placeholderTextColor={palette.textSubtle}
              keyboardType="phone-pad"
              maxLength={10}
            />
            {phoneError ? <Text style={s.error}>{phoneError}</Text> : null}
            <Text style={s.label}>Notes for the salon</Text>
            <TextInput value={notes} onChangeText={setNotes} style={[s.input, s.multiline]} multiline placeholder="Tell us about your hair goals" placeholderTextColor={palette.textSubtle} />
            <Pressable disabled={bookingBusy} style={s.primary} onPress={() => void submitBooking()}>
              {bookingBusy ? <ActivityIndicator color={palette.textOnDark} /> : <><Text style={s.primaryText}>Confirm booking</Text><Ionicons name="arrow-forward" size={17} color={palette.accent} /></>}
            </Pressable>
          </View>
        ) : null}
        {!bookingOpen ? (
          <>
            <View style={s.searchBox}>
              <Ionicons name="search-outline" size={17} color={palette.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search service, stylist, date or status..."
                placeholderTextColor={palette.textSubtle}
                style={s.searchInput}
                returnKeyType="search"
              />
              {searchQuery ? (
                <Pressable onPress={() => setSearchQuery("")} accessibilityLabel="Clear appointment search">
                  <Ionicons name="close-circle" size={18} color={palette.textMuted} />
                </Pressable>
              ) : null}
            </View>
            <View style={s.appointmentFilters}>
              {(["all", "upcoming", "completed", "rejected"] as AppointmentFilter[]).map((filter) => {
                const label = filter === "all" ? "All" : filter === "rejected" ? "Rejected" : filter[0].toUpperCase() + filter.slice(1);
                return (
                  <Pressable
                    key={filter}
                    style={[s.appointmentFilter, appointmentFilter === filter && s.appointmentFilterActive]}
                    onPress={() => setAppointmentFilter(filter)}
                  >
                    <Text style={[s.appointmentFilterText, appointmentFilter === filter && s.appointmentFilterTextActive]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        {!bookingOpen ? filteredItems.map((item) => (
          <AppointmentCard
            item={item}
            key={item.id}
            onChanged={() => void load()}
          />
        )) : null}
        {!bookingOpen && !loading && !error && !filteredItems.length ? (
          <View style={s.empty}>
            <Text style={s.cardTitle}>{query ? "No matching appointments" : appointmentFilter === "all" ? "No appointments yet" : `No ${appointmentFilter} appointments`}</Text>
            <Text style={s.muted}>{query ? "Try a different name, service or date." : appointmentFilter === "all" ? "Your next good hair day can start here." : "Try another appointment filter."}</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    marginTop: 12,
    gap: 8,
  },
  searchInput: { flex: 1, color: palette.text, fontSize: 14, paddingVertical: 8 },
  content: { padding: 18, paddingBottom: 40 },
  headingRow: { paddingVertical: 12, flexDirection: "row", alignItems: "flex-start", gap: 12 },
  headingCopy: { flex: 1 },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  title: {
    color: palette.text,
    fontSize: 28,
    lineHeight: 34,
    ...displayFace,
    letterSpacing: -0.5,
    marginTop: 6,
  },
  subtitle: { color: palette.textMuted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
    shadowColor: palette.text,
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  readOnlyCard: {
    backgroundColor: palette.secondary,
    borderColor: palette.border,
    shadowOpacity: 0,
    elevation: 0,
  },
  cardTitle: { color: palette.text, fontSize: 16, fontWeight: "700" },
  muted: { color: palette.textMuted, fontSize: 12, marginTop: 4, lineHeight: 17 },
  status: { color: palette.success, fontWeight: "700", marginTop: 8 },
  appointmentTop: { flexDirection: "row", alignItems: "center" },
  appointmentIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center", marginRight: 11 },
  appointmentIdentity: { flex: 1, minWidth: 0 },
  statusBadge: { backgroundColor: palette.successBg, borderWidth: 1, borderColor: palette.successBorder, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8 },
  statusBadgeText: { color: palette.success, fontSize: 12, fontWeight: "700" },
  readOnlyStatusBadge: { backgroundColor: palette.border, borderColor: palette.border },
  readOnlyStatusText: { color: palette.textSecondary },
  appointmentFilters: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18, marginBottom: 4 },
  appointmentFilter: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderColor: palette.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.surface },
  appointmentFilterActive: { backgroundColor: palette.text, borderColor: palette.text },
  appointmentFilterText: { color: palette.textSecondary, fontSize: 12, fontWeight: "700" },
  appointmentFilterTextActive: { color: palette.textOnDark },
  appointmentDetails: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderTopColor: palette.borderLight, marginTop: 14, paddingTop: 12 },
  detailItem: { flexDirection: "row", alignItems: "center", marginRight: 14, marginBottom: 4 },
  detailText: { color: palette.textSecondary, fontSize: 12, fontWeight: "600", marginLeft: 5 },
  primary: {
    backgroundColor: palette.text,
    minHeight: 52,
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  topBookButton: {
    minHeight: 46,
    backgroundColor: palette.text,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 15,
    paddingVertical: 10,
    marginTop: 4,
  },
  topBookText: { color: palette.textOnDark, fontWeight: "700", fontSize: 12 },
  backToList: { marginTop: 14, marginBottom: 2 },
  backToListText: { color: palette.accentDark, fontWeight: "700" },
  bookingCard: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    marginTop: 16,
    shadowColor: palette.text,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  formTitle: { color: palette.text, fontSize: 20, fontWeight: "700" },
  formSubtitle: { color: palette.textMuted, fontSize: 12, marginTop: 4 },
  bookingHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  bookingHeaderIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center" },
  providerCard: { flexDirection: "row", alignItems: "center", backgroundColor: palette.background, borderRadius: 15, padding: 11, marginTop: 16 },
  providerAvatar: { width: 40, height: 40, borderRadius: 13, backgroundColor: palette.surface, alignItems: "center", justifyContent: "center", marginRight: 10 },
  providerCopy: { flex: 1 },
  providerName: { color: palette.text, fontSize: 14, fontWeight: "700" },
  providerMeta: { color: palette.textMuted, fontSize: 12, marginTop: 3 },
  label: {
    color: palette.text,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 18,
    marginBottom: 7,
  },
  choices: { gap: 8 },
  timeChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  fieldError: { borderColor: palette.danger, borderWidth: 1, backgroundColor: palette.dangerBg },
  timeChoice: {
    width: "31%",
    minWidth: 0,
    alignItems: "center",
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 11,
  },
  selectedTimeChoice: { backgroundColor: palette.text, borderColor: palette.text },
  selectedTimeChoiceText: { color: palette.textOnDark },
  choice: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 12,
  },
  selectField: { minHeight: 50, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: palette.background, borderColor: palette.border, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13 },
  selectCopy: { flex: 1 },
  selectMenu: { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1, borderRadius: 13, marginTop: 6, overflow: "hidden" },
  selectOption: { paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.borderLight },
  selected: { borderColor: palette.text, backgroundColor: palette.accentSoft },
  choiceText: { color: palette.text, fontWeight: "700", fontSize: 13 },
  input: {
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 13,
    color: palette.text,
  },
  inputError: { borderColor: palette.danger },
  calendarPanel: { borderWidth: 1, borderColor: palette.border, borderRadius: 16, padding: 12, backgroundColor: palette.background, marginBottom: 4 },
  calendarHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  monthButton: { width: 34, height: 34, borderRadius: 12, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, alignItems: "center", justifyContent: "center" },
  monthButtonText: { color: palette.text, fontSize: 22, lineHeight: 24 },
  monthTitle: { color: palette.text, fontWeight: "700" },
  weekdays: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  weekday: { width: "14.2%", textAlign: "center", color: palette.textMuted, fontSize: 12, fontWeight: "700" },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarDay: { width: "14.2%", minHeight: 42, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  calendarDayText: { fontVariant: ["tabular-nums"], color: palette.text, fontSize: 14, fontWeight: "700" },
  selectedDay: { backgroundColor: palette.primary },
  selectedDayText: { color: palette.accent },
  outsideDay: { opacity: 0.3 },
  outsideDayText: { color: palette.textMuted },
  multiline: { minHeight: 90, textAlignVertical: "top" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12, alignItems: "center" },
  smallInput: {
    flex: 1,
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
    color: palette.text,
    fontSize: 12,
  },
  reschedulePill: {
    minHeight: 44, justifyContent: "center",
    backgroundColor: palette.text,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  rescheduleText: { color: palette.textOnDark, fontSize: 12, fontWeight: "700" },
  cancelPill: {
    minHeight: 44, justifyContent: "center",
    backgroundColor: palette.dangerBg,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  cancelText: { color: palette.danger, fontSize: 12, fontWeight: "700" },
  readOnlyText: {
    color: palette.textMuted,
    fontSize: 12,
    marginTop: 12,
    fontStyle: "italic",
  },
  action: { color: palette.accentDark, fontWeight: "700", marginRight: 16 },
  success: { color: palette.success, marginTop: 10 },
  empty: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 24,
    marginTop: 20,
    alignItems: "center",
  },
  error: { color: palette.danger, marginVertical: 12 },
});
