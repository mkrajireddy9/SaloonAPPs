import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import { Appointment } from "../appointments/appointment.entity";
import { User, UserRole } from "../auth/user.entity";
import {
  CustomerHistoryQueryDto,
  UpdateCustomerProfileDto,
} from "./customer.dto";

type RequestUser = {
  id: string;
  email: string;
  role: UserRole;
  salonId?: string;
};

@Injectable()
export class CustomerService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
  ) {}

  private page(query: CustomerHistoryQueryDto) {
    return {
      page: Math.max(1, Number(query.page) || 1),
      pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
    };
  }

  private matches(appointment: Appointment, query: CustomerHistoryQueryDto) {
    return (
      (!query.dateFrom || appointment.date >= query.dateFrom) &&
      (!query.dateTo || appointment.date <= query.dateTo) &&
      (!query.service ||
        appointment.service
          .toLowerCase()
          .includes(query.service.toLowerCase())) &&
      (!query.stylist ||
        appointment.stylist
          .toLowerCase()
          .includes(query.stylist.toLowerCase())) &&
      (!query.branchId || appointment.branchId === query.branchId) &&
      (!query.status || appointment.status === query.status)
    );
  }

  private async appointmentsFor(
    user: { id: string; email: string },
    salonId?: string,
  ) {
    if (!user.id || !user.email) throw new NotFoundException("Customer account not found");
    const records = await this.appointments.find({
      where: [
        { customerId: user.id, ...(salonId ? { salonId } : {}) },
        { customerId: IsNull(), guestEmail: user.email, ...(salonId ? { salonId } : {}) },
      ],
      order: { date: "DESC", time: "DESC" },
    });
    return [...new Map(records.map((item) => [item.id, item])).values()];
  }

  async getProfile(user: RequestUser) {
    if (!user.id) throw new NotFoundException("Customer account not found");
    const customer = await this.users.findOne({
      where: { id: user.id, role: UserRole.USER },
    });
    if (!customer) throw new NotFoundException("Customer account not found");
    return this.profile(customer);
  }

  async updateProfile(user: RequestUser, dto: UpdateCustomerProfileDto) {
    if (!user.id) throw new NotFoundException("Customer account not found");
    const customer = await this.users.findOne({
      where: { id: user.id, role: UserRole.USER },
    });
    if (!customer) throw new NotFoundException("Customer account not found");
    const email = dto.email?.trim().toLowerCase();
    if (email && email !== customer.email)
      throw new ConflictException("Your sign-in email cannot be changed here");
    const mobileLogin = customer.email.endsWith("@users.halo.local");
    if (mobileLogin && dto.phone !== undefined && dto.phone?.trim() !== customer.phone)
      throw new ConflictException("Your verified mobile number cannot be changed here");
    if(dto.phone!==undefined&&dto.phone?.trim()!==customer.phone){
      customer.waConsent=null;customer.waPhone=null;
      customer.notificationPreferences={...customer.notificationPreferences,whatsapp:false,rebooking:false};
    }
    Object.assign(customer, {
      name: dto.name?.trim() || customer.name,
      phone: mobileLogin || dto.phone === undefined ? customer.phone : dto.phone?.trim() || null,
      location: dto.location === undefined ? customer.location : dto.location?.trim() || null,
      texture: dto.texture === undefined ? customer.texture : dto.texture?.trim() || null,
      length: dto.length === undefined ? customer.length : dto.length?.trim() || null,
      preferredStylist: dto.preferredStylist === undefined ? customer.preferredStylist : dto.preferredStylist?.trim() || null,
    });
    return this.profile(await this.users.save(customer));
  }

  async history(user: RequestUser, query: CustomerHistoryQueryDto) {
    return this.paginatedHistory(await this.appointmentsFor(user), query);
  }

  async customerHistory(
    id: string,
    query: CustomerHistoryQueryDto,
    salonId?: string,
  ) {
    const customer = await this.users.findOne({ where: { id, role: UserRole.USER } });
    if (!customer) throw new NotFoundException("Customer account not found");
    const appointments = await this.appointmentsFor(customer, salonId);
    if (salonId && !appointments.length)
      throw new NotFoundException("Customer is not part of this salon");
    return this.paginatedHistory(appointments, query);
  }

  private paginatedHistory(
    records: Appointment[],
    query: CustomerHistoryQueryDto,
  ) {
    const filtered = records.filter((item) => this.matches(item, query));
    const { page, pageSize } = this.page(query);
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(filtered.length / pageSize)),
    };
  }

  async list(query: CustomerHistoryQueryDto, salonId?: string) {
    const customers = await this.users.find({
      where: { role: UserRole.USER },
      order: { createdAt: "DESC" },
    });
    const search = query.search?.trim().toLowerCase();
    const records = (
      await Promise.all(
        customers.map(async (customer) => {
          const appointments = await this.appointmentsFor(customer, salonId);
          if (salonId && !appointments.length) return null;
          const filtered = appointments.filter((item) =>
            this.matches(item, query),
          );
          const searchable = [
            customer.name,
            customer.email,
            customer.phone || "",
          ]
            .join(" ")
            .toLowerCase();
          if (search && !searchable.includes(search)) return null;
          if (
            (query.dateFrom ||
              query.dateTo ||
              query.service ||
              query.stylist ||
              query.branchId ||
              query.status) &&
            !filtered.length
          )
            return null;
          return {
            ...this.profile(customer),
            appointmentCount: appointments.length,
            filteredAppointmentCount: filtered.length,
            lastAppointment: appointments[0] || null,
          };
        }),
      )
    ).filter(Boolean) as Array<Record<string, unknown>>;
    const { page, pageSize } = this.page(query);
    return {
      items: records.slice((page - 1) * pageSize, page * pageSize),
      total: records.length,
      page,
      pageSize,
      pageCount: Math.max(1, Math.ceil(records.length / pageSize)),
    };
  }

  async exportCsv(query: CustomerHistoryQueryDto, salonId?: string) {
    const result = await this.list(
      { ...query, page: 1, pageSize: 100000 },
      salonId,
    );
    const header = [
      "Name",
      "Email",
      "Phone",
      "Location",
      "Visits",
      "Last appointment",
      "Last service",
      "Last status",
    ];
    const rows = result.items.map((item: any) => [
      item.name,
      item.email,
      item.phone || "",
      item.location || "",
      item.appointmentCount,
      item.lastAppointment?.date || "",
      item.lastAppointment?.service || "",
      item.lastAppointment?.status || "",
    ]);
    return [header, ...rows]
      .map((row) =>
        row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");
  }

  private profile(user: User) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || "",
      location: user.location || "",
      texture: user.texture || "",
      length: user.length || "",
      preferredStylist: user.preferredStylist || "",
      createdAt: user.createdAt,
      active: user.active,
      lastSeenAt: user.lastSeenAt,
      lastLoginAt: user.lastLoginAt,
      lastLogoutAt: user.lastLogoutAt,
    };
  }
}
