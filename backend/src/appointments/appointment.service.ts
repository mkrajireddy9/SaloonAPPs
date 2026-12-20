import {
  ConflictException,
  ForbiddenException,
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
    const toMinutes = (value: string) => {
      const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
      if (!match) return -1;
      let hour = Number(match[1]);
      const minute = Number(match[2]);
      const meridiem = match[3]?.toUpperCase();
      if (meridiem === "PM" && hour < 12) hour += 12;
      if (meridiem === "AM" && hour === 12) hour = 0;
      return hour * 60 + minute;
    };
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
    return { salon, branch, requested, open, close };
  }

  findAll(user: {
    id?: string;
    salonId?: string;
    email: string;
    role: UserRole;
  }) {
    return this.repo.find({
      where:
        isAdminRole(user.role)
          ? { salonId: user.salonId || undefined }
          : user.id
            ? [{ customerId: user.id }, { customerId: IsNull(), guestEmail: user.email }]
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
    const stylist = dto.stylist || "Meera Nair";
    if (
      new Date(`${dto.date}T00:00:00`).getTime() <
      new Date(new Date().toDateString()).getTime()
    )
      throw new ConflictException(
        "Appointments must be scheduled for today or a future date",
      );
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
    const durationMinutes = details.reduce(
      (total, detail) => total + (detail?.durationMinutes || 60),
      0,
    );
    const price = details.reduce(
      (total, detail) => total + (detail?.price || 0),
      0,
    );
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
    const conflict = await this.repo.findOne({
      where: {
        date: dto.date,
        time: dto.time,
        stylist,
        salonId: salon.id,
        status: In(["Requested", "Confirmed"]),
      },
    });
    if (conflict)
      throw new ConflictException(
        "That stylist is already requested for this time",
      );
    let saved: Appointment;
    try {
      saved = await this.repo.save(
        this.repo.create({
          ...dto,
          salonId: salon.id,
          branchId: branch.id,
          customerId: user.role === UserRole.USER ? user.id || null : null,
          guestName:
            user.role === UserRole.USER
              ? accountName
              : dto.guestName || "Ananya Rao",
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
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        throw new ConflictException(
          "That stylist is already requested for this time",
        );
      throw error;
    }
    await this.notifications.queueForAppointment(saved, "appointment.created");
    return saved;
  }

  async updateStatus(
    id: string,
    dto: UpdateAppointmentStatusDto,
    salonId?: string,
  ) {
    const appointment = await this.repo.findOne({
      where: { id, ...(salonId ? { salonId } : {}) },
    });
    if (!appointment) throw new NotFoundException("Appointment not found");
    appointment.status = dto.status;
    const saved = await this.repo.save(appointment);
    if (dto.status === "Completed" && saved.guestEmail) {
      await this.memberships.useForCompletedAppointment(saved, dto.sessionsUsed);
    }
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
      where:
        isAdminRole(user.role)
          ? { id, ...(user.salonId ? { salonId: user.salonId } : {}) }
          : user.id
            ? [{ id, customerId: user.id }, { id, customerId: IsNull(), guestEmail: user.email }]
            : { id, guestEmail: user.email },
    });
    if (!appointment) throw new NotFoundException("Appointment not found");
    if (appointment.status === "Cancelled") return appointment;
    appointment.status = "Cancelled";
    const saved = await this.repo.save(appointment);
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
    const appointment = await this.repo.findOne({
      where:
        isAdminRole(user.role)
          ? { id, ...(user.salonId ? { salonId: user.salonId } : {}) }
          : user.id
            ? [{ id, customerId: user.id }, { id, customerId: IsNull(), guestEmail: user.email }]
            : { id, guestEmail: user.email },
    });
    if (!appointment) throw new NotFoundException("Appointment not found");
    if (appointment.status === "Cancelled")
      throw new ConflictException(
        "Cancelled appointments cannot be rescheduled",
      );
    if (
      new Date(`${dto.date}T00:00:00`).getTime() <
      new Date(new Date().toDateString()).getTime()
    )
      throw new ConflictException(
        "Appointments must be scheduled for today or a future date",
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
    const conflict = await this.repo.findOne({
      where: {
        date: dto.date,
        time: dto.time,
        branchId: appointment.branchId,
        salonId: appointment.salonId || undefined,
        stylist: appointment.stylist,
        status: In(["Requested", "Confirmed"]),
      },
    });
    if (conflict && conflict.id !== appointment.id)
      throw new ConflictException(
        "That stylist is already requested for this time",
      );
    appointment.date = dto.date;
    appointment.time = dto.time;
    appointment.status = "Requested";
    let saved: Appointment;
    try {
      saved = await this.repo.save(appointment);
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        throw new ConflictException(
          "That stylist is already requested for this time",
        );
      throw error;
    }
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
    if (!salon.active) return [];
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
    const toMinutes = (value: string) => {
      const [hour, minute] = value.split(":").map(Number);
      return hour * 60 + minute;
    };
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
          (salon.serviceDetails?.find((detail) => detail.name === item)
            ?.durationMinutes || 60),
        0,
      ) || 60;
    const booked = await this.repo.find({
      where: {
        date,
        branchId: branch.id,
        salonId: salon.id,
        ...(stylist ? { stylist } : {}),
        status: In(["Requested", "Confirmed"]),
      },
    });
    const parseTime = (value: string) => {
      const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
      if (!match) return -1;
      let hour = Number(match[1]);
      const minute = Number(match[2]);
      const meridiem = match[3]?.toUpperCase();
      if (meridiem === "PM" && hour < 12) hour += 12;
      if (meridiem === "AM" && hour === 12) hour = 0;
      return hour * 60 + minute;
    };
    const overlaps = (start: number) =>
      booked.some((item) => {
        const bookedStart = parseTime(item.time);
        return (
          bookedStart >= 0 &&
          start < bookedStart + (item.durationMinutes || 60) &&
          start + duration > bookedStart
        );
      });
    const result: string[] = [];
    for (let minute = open; minute + duration <= close; minute += 30) {
      const hour24 = Math.floor(minute / 60);
      const hour = hour24 % 12 || 12;
      const label = `${hour}:${String(minute % 60).padStart(2, "0")} ${hour24 >= 12 ? "PM" : "AM"}`;
      if (!overlaps(minute)) result.push(label);
    }
    return result;
  }
}
