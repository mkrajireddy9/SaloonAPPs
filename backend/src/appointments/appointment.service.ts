import {
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";
import {
  CreateAppointmentDto,
  RescheduleAppointmentDto,
  UpdateAppointmentStatusDto,
} from "./appointment.dto";
import { Appointment } from "./appointment.entity";
import { isAdminRole, UserRole } from "../auth/user.entity";
import { User } from "../auth/user.entity";
import { Salon } from "../salon/salon.entity";
import { NotificationService } from "../notifications/notification.service";
import { MembershipService } from "../memberships/membership.service";

function toMinutes(value: string) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return -1;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minute > 59 || hour > 23 || (meridiem && (hour < 1 || hour > 12)))
    return -1;
  if (meridiem === "PM" && hour < 12) hour += 12;
  if (meridiem === "AM" && hour === 12) hour = 0;
  return hour * 60 + minute;
}
function elapsed(date: string, minute: number) {
  const midnight = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(midnight) ||
    new Date(midnight).toISOString().slice(0, 10) !== date
  )
    return true;
  const zone = process.env.SALON_TIMEZONE || "Asia/Kolkata";
  const now = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return (
    date < now.slice(0, 10) ||
    (date === now.slice(0, 10) && minute <= toMinutes(now.slice(-5)))
  );
}

function overlaps(item: Appointment, start: number, duration: number) {
  const other = toMinutes(item.time);
  return (
    start < other + (item.durationMinutes || 60) && other < start + duration
  );
}

@Injectable()
export class AppointmentService {
  constructor(
    @InjectRepository(Appointment)
    private readonly repo: Repository<Appointment>,
    @InjectRepository(Salon) private readonly salons: Repository<Salon>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly notifications: NotificationService,
    private readonly memberships: MembershipService,
  ) {}

  private getBranch(salon: Salon, branchId?: string) {
    const branches = salon.branches || [];
    const branch =
      branches.find((item) => item.id === (branchId || "main")) ||
      (!branchId ? branches.find((item) => item.active !== false) : undefined);
    if (!branch)
      throw new ConflictException("The selected salon branch was not found");
    if (branch.active === false)
      throw new ConflictException(
        "The selected salon branch is not accepting appointments",
      );
    return branch;
  }

  private async validateSlot(
    date: string,
    time: string,
    durationMinutes = 30,
    branchId?: string,
    salonId?: string,
  ) {
    const salon = salonId
      ? await this.salons.findOne({ where: { id: salonId } })
      : await this.salons.findOne({ where: {} });
    if (!salon)
      throw new ConflictException("Salon booking settings are not configured");
    if (!salon.active)
      throw new ConflictException("This salon is not accepting appointments");
    const branch = this.getBranch(salon, branchId);
    const weekday = new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
    });
    if ((branch.closedDays || salon.closedDays || []).includes(weekday))
      throw new ConflictException(
        `The selected branch is closed on ${weekday}`,
      );
    const requested = toMinutes(time);
    const open = toMinutes(
      branch.openingHours?.open || salon.openingHours?.open || "09:00",
    );
    const close = toMinutes(
      branch.openingHours?.close || salon.openingHours?.close || "19:00",
    );
    if (
      requested < 0 ||
      requested < open ||
      requested + durationMinutes > close
    )
      throw new ConflictException(
        `This appointment must fit between ${branch.openingHours?.open || "09:00"} and ${branch.openingHours?.close || "19:00"}`,
      );
    if (elapsed(date, requested))
      throw new ConflictException("Choose a future appointment time");
    return { salon, branch, requested, open, close };
  }

  findAll(user: {
    id?: string;
    salonId?: string;
    email: string;
    role: UserRole;
  }) {
    return this.repo.find({
      where: isAdminRole(user.role)
        ? { salonId: user.salonId || undefined }
        : user.id
          ? [
              { customerId: user.id },
              { customerId: IsNull(), guestEmail: user.email },
            ]
          : { guestEmail: user.email },
      order: { createdAt: "DESC" },
    });
  }

  async create(
    dto: CreateAppointmentDto,
    user: {
      id?: string;
      email: string;
      name: string;
      role: UserRole;
      salonId?: string;
    },
  ) {
    if (user.role === UserRole.PLATFORM_ADMIN)
      throw new ForbiddenException(
        "Platform admins must use platform-scoped appointment operations",
      );
    if (user.role === UserRole.ADMIN && !user.salonId)
      throw new ForbiddenException("Salon admin has no assigned salon");
    if (user.role === UserRole.ADMIN && dto.salonId !== user.salonId)
      throw new ForbiddenException(
        "A salon admin can only create appointments for their own salon",
      );
    const account = user.id
      ? await this.users.findOne({ where: { id: user.id } })
      : undefined;
    const accountName = account?.name || user.name;
    const accountEmail = account?.email || user.email;
    const accountPhone = account?.phone || "";
    const stylist = dto.stylist?.trim();
    if (!stylist) throw new BadRequestException("Choose a stylist");

    const requestedSalonId =
      user.role === UserRole.ADMIN ? user.salonId : dto.salonId;
    const salon = requestedSalonId
      ? await this.salons.findOne({ where: { id: requestedSalonId } })
      : await this.salons.findOne({ where: {} });
    if (!salon)
      throw new ConflictException("Salon booking settings are not configured");
    if (!salon.active)
      throw new ConflictException("This salon is not accepting appointments");
    const branch = this.getBranch(salon, dto.branchId);
    const requestedServices = dto.service
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const availableServices = branch.services?.length
      ? branch.services
      : salon.services;
    const availableStylists = branch.stylists?.length
      ? branch.stylists
      : salon.stylists;
    if (
      !requestedServices.length ||
      requestedServices.some((item) => !availableServices.includes(item))
    )
      throw new ConflictException(
        "One or more selected services are not available at the selected branch",
      );
    if (!availableStylists.includes(stylist))
      throw new ConflictException(
        "That stylist is not available at the selected branch",
      );
    const details = requestedServices.map((service) =>
      salon.serviceDetails?.find((item) => item.name === service),
    );
    if (details.some((item) => item?.active === false))
      throw new ConflictException("This service is unavailable");
    const durationMinutes = details.reduce(
      (total, detail) => total + (Number(detail?.durationMinutes) || 60),
      0,
    );
    const price=details.reduce((total,item)=>{
      const regular=Number(item?.price||0);
      const offer=Number(item?.discountPrice);
      const percent=Number(item?.discountPercent||0);
      const unit=offer>0&&offer<regular?offer:Math.round(regular*(1-percent/100));
      if(!Number.isSafeInteger(unit)||unit<0||unit>regular)throw new ConflictException("Check this service's price");
      return total+unit;
    },0);
    const slot = await this.validateSlot(
      dto.date,
      dto.time,
      durationMinutes,
      branch.id,
      salon.id,
    );
    const schedule = slot.salon.stylistSchedules?.[stylist];
    const weekday = new Date(`${dto.date}T00:00:00`).toLocaleDateString(
      "en-US",
      { weekday: "long" },
    );
    if (
      schedule &&
      (!schedule.workingDays.includes(weekday) ||
        schedule.leaveDates.includes(dto.date))
    )
      throw new ConflictException(`${stylist} is unavailable on this date`);
    const saved = await this.repo.manager.transaction((manager) =>
      this.reserve(
        manager.getRepository(Appointment),
        this.repo.create({
          ...dto,
          salonId: salon.id,
          branchId: branch.id,
          customerId: user.role === UserRole.USER ? user.id || null : null,
          guestName:
            user.role === UserRole.USER
              ? accountName
              : dto.guestName || "Walk-in",
          guestEmail:
            user.role === UserRole.USER ? accountEmail : dto.guestEmail || "",
          guestPhone:
            user.role === UserRole.USER
              ? accountPhone || dto.guestPhone || ""
              : dto.guestPhone || "",
          stylist,
          durationMinutes,
          price,
          status: "Requested",
        }),
      ),
    );
    await this.notifications.queueForAppointment(saved, "appointment.created");
    return saved;
  }

  private async reserve(repo: Repository<Appointment>, visit: Appointment) {
    const { salonId, date, stylist } = visit;
    if(!visit.id && !(await repo.query("SELECT id FROM salons WHERE id=$1 AND active FOR SHARE",[salonId])).length)throw new ConflictException("Salon unavailable")
    if (!visit.id && (await repo.query("SELECT 1 FROM halo_current_terms WHERE salon=$1 AND status='Expired'", [salonId])).length)
      throw new ConflictException("This salon is temporarily unavailable for new bookings");
    // Serialize reservations across API replicas and branches for this stylist.
    await repo.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      JSON.stringify([salonId, date, stylist]),
    ]);
    const busy = await repo.find({
      where: { salonId, date, stylist, status: In(["Requested", "Confirmed"]) },
    });
    if (
      busy.some(
        (other) =>
          other.id !== visit.id &&
          overlaps(other, toMinutes(visit.time), visit.durationMinutes || 60),
      )
    )
      throw new ConflictException(
        "That stylist is already booked during this visit",
      );
    return repo.save(visit);
  }

  async updateStatus(
    id: string,
    dto: UpdateAppointmentStatusDto,
    salonId?: string,
  ) {
    const { saved, changed } = await this.repo.manager.transaction(
      async (manager) => {
        const appointment = await manager.findOne(Appointment, {
          where: { id, ...(salonId ? { salonId } : {}) },
          lock: { mode: "pessimistic_write" },
        });
        if (!appointment) throw new NotFoundException("Appointment not found");
        if (appointment.status === dto.status)
          return { saved: appointment, changed: false };
        if (
          ["Completed", "Cancelled"].includes(appointment.status) ||
          dto.status === "Requested"
        )
          throw new ConflictException("This status change is unavailable");
        appointment.status = dto.status;
        const saved = await manager.save(appointment);
        if (dto.status === "Completed" && saved.guestEmail)
          await this.memberships.useForCompletedAppointment(
            saved,
            dto.sessionsUsed,
            manager,
          );
        return { saved, changed: true };
      },
    );
    if (!changed) return saved;
    await this.notifications.queueForAppointment(
      saved,
      `appointment.${dto.status.toLowerCase()}`,
    );
    return saved;
  }

  async cancel(
    id: string,
    user: { id?: string; email: string; role: UserRole; salonId?: string },
  ) {
    const appointment = await this.repo.findOne({
      where: isAdminRole(user.role)
        ? { id, ...(user.salonId ? { salonId: user.salonId } : {}) }
        : user.id
          ? [
              { id, customerId: user.id },
              { id, customerId: IsNull(), guestEmail: user.email },
            ]
          : { id, guestEmail: user.email },
    });
    if (!appointment) throw new NotFoundException("Appointment not found");
    if (appointment.status === "Cancelled") return appointment;
    if(!isAdminRole(user.role)&&elapsed(appointment.date,toMinutes(appointment.time)))throw new ConflictException("This visit has started. Contact the salon for assistance.")
    const updated = await this.repo.update(
      { id,date:appointment.date,time:appointment.time,status: In(["Requested", "Confirmed"]) },
      { status: "Cancelled" },
    );
    if (!updated.affected)
      throw new ConflictException("This appointment cannot be cancelled");
    const saved = await this.repo.findOneByOrFail({ id });
    await this.notifications.queueForAppointment(
      saved,
      "appointment.cancelled",
    );
    return saved;
  }

  async reschedule(
    id: string,
    dto: RescheduleAppointmentDto,
    user: { id?: string; email: string; role: UserRole; salonId?: string },
  ) {
    const saved = await this.repo.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Appointment);
      const appointment = await repo.findOne({
        lock: { mode: "pessimistic_write" },
        where: isAdminRole(user.role)
          ? { id, ...(user.salonId ? { salonId: user.salonId } : {}) }
          : user.id
            ? [
                { id, customerId: user.id },
                { id, customerId: IsNull(), guestEmail: user.email },
              ]
            : { id, guestEmail: user.email },
      });
      if (!appointment) throw new NotFoundException("Appointment not found");
      if (!["Requested", "Confirmed"].includes(appointment.status))
        throw new ConflictException(
          "Closed appointments cannot be rescheduled",
        );

      await this.validateSlot(
        dto.date,
        dto.time,
        appointment.durationMinutes || 60,
        appointment.branchId,
        appointment.salonId || undefined,
      );
      const salon = appointment.salonId
        ? await this.salons.findOne({ where: { id: appointment.salonId } })
        : await this.salons.findOne({ where: {} });
      const weekday = new Date(`${dto.date}T00:00:00`).toLocaleDateString(
        "en-US",
        { weekday: "long" },
      );
      const branch = salon
        ? this.getBranch(salon, appointment.branchId)
        : undefined;
      const schedule = salon?.stylistSchedules?.[appointment.stylist];
      if (
        (branch?.closedDays || salon?.closedDays || []).includes(weekday) ||
        (schedule &&
          (!schedule.workingDays.includes(weekday) ||
            schedule.leaveDates.includes(dto.date)))
      )
        throw new ConflictException(
          `${appointment.stylist} is unavailable on this date`,
        );
      appointment.date = dto.date;
      appointment.time = dto.time;
      appointment.status = "Requested";
      return this.reserve(repo, appointment);
    });
    await this.notifications.queueForAppointment(
      saved,
      "appointment.rescheduled",
    );
    return saved;
  }

  async slots(
    date: string,
    stylist?: string,
    service?: string,
    branchId?: string,
    salonId?: string,
  ) {
    const salon = (await salonId)
      ? await this.salons.findOne({ where: { id: salonId } })
      : await this.salons.findOne({ where: {} });
    if (!salon) return [];
    if (!salon.active || (await this.repo.query("SELECT 1 FROM halo_current_terms WHERE salon=$1 AND status='Expired'",[salon.id])).length) return [];
    const branch = this.getBranch(salon, branchId);
    const weekday = new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
    });
    if ((branch.closedDays || salon.closedDays || []).includes(weekday))
      return [];
    const requestedServices =
      service
        ?.split(",")
        .map((item) => item.trim())
        .filter(Boolean) || [];
    const availableServices = branch.services?.length
      ? branch.services
      : salon.services;
    if (requestedServices.some((item) => !availableServices.includes(item)))
      return [];
    if (
      stylist &&
      (branch.stylists?.length ? branch.stylists : salon.stylists).indexOf(
        stylist,
      ) < 0
    )
      return [];
    const schedule = stylist ? salon.stylistSchedules?.[stylist] : undefined;
    if (
      schedule &&
      (!schedule.workingDays.includes(weekday) ||
        schedule.leaveDates.includes(date))
    )
      return [];
    if (
      requestedServices.some((name) =>
        salon.serviceDetails?.some(
          (d) => d.name === name && d.active === false,
        ),
      )
    )
      return [];
    const open = toMinutes(
      branch.openingHours?.open || salon.openingHours.open,
    );
    const close = toMinutes(
      branch.openingHours?.close || salon.openingHours.close,
    );
    const duration =
      requestedServices.reduce(
        (total, item) =>
          total +
          (Number(salon.serviceDetails?.find((detail) => detail.name === item)
            ?.durationMinutes) || 60),
        0,
      ) || 60;
    const booked = await this.repo.find({
      where: {
        date,
        salonId: salon.id,
        ...(stylist ? { stylist } : {}),
        status: In(["Requested", "Confirmed"]),
      },
    });
    const result: string[] = [];
    for (let minute = open; minute + duration <= close; minute += 30) {
      const hour24 = Math.floor(minute / 60);
      const hour = hour24 % 12 || 12;
      const label = `${hour}:${String(minute % 60).padStart(2, "0")} ${hour24 >= 12 ? "PM" : "AM"}`;
      if (
        !elapsed(date, minute) &&
        !booked.some((item) => overlaps(item, minute, duration))
      )
        result.push(label);
    }
    return result;
  }
}
