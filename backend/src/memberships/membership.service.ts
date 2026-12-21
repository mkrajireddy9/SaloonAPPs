import {allowed,requireFeature} from "../business/limits";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Appointment } from "../appointments/appointment.entity";
import { EntityManager, In, Repository } from "typeorm";
import { isAdminRole, User, UserRole } from "../auth/user.entity";
import {
  CreateMembershipDto,
  CreateMembershipPlanDto,
  UpdateMembershipDto,
  UseMembershipDto,
} from "./membership.dto";
import {
  Membership,
  MembershipPlan,
  MembershipUsage,
} from "./membership.entity";

type RequestUser = {
  id: string;
  email: string;
  role: UserRole;
  salonId?: string;
};

@Injectable()
export class MembershipService {
  constructor(
    @InjectRepository(MembershipPlan)
    private readonly plans: Repository<MembershipPlan>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(MembershipUsage)
    private readonly usages: Repository<MembershipUsage>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  private requireSalon(user: RequestUser) {
    if (!isAdminRole(user.role) || !user.salonId)
      throw new ForbiddenException("A salon administrator is required");
    return user.salonId;
  }

  private async withDetails(items: Membership[]) {
    const planIds = [...new Set(items.map((item) => item.planId))];
    const plans = await this.plans.findByIds(planIds);
    const planMap = new Map(plans.map((plan) => [plan.id, plan]));
    if (!items.length) return [];
    const usage = await this.usages.find({
      where: { membershipId: In(items.map((item) => item.id)) },
      order: { usedAt: "DESC" },
    });
    return items.map((item) => ({
      ...item,
      plan: planMap.get(item.planId) || null,
      usage: usage.filter((entry) => entry.membershipId === item.id),
    }));
  }

  async listPlans(salonId?: string, user?: RequestUser) {
    if (isAdminRole(user?.role)) {
      const ownSalon = this.requireSalon(user!);
      return this.plans.find({
        where: { salonId: ownSalon },
        order: { createdAt: "DESC" },
      });
    }
    if (!salonId||!await allowed(this.plans.manager,salonId,"memberships")) return [];
    return this.plans.find({
      where: { salonId, active: true },
      order: { createdAt: "DESC" },
    });
  }

  async createPlan(dto: CreateMembershipPlanDto, user: RequestUser) {
    const salonId = this.requireSalon(user);
    await requireFeature(this.plans.manager,salonId,"memberships");
    if (!dto.name?.trim() || Number(dto.sessionCount) < 1)
      throw new ConflictException(
        "Plan name and at least one session are required",
      );
    return this.plans.save(
      this.plans.create({
        salonId,
        name: dto.name.trim(),
        price: Math.max(0, Number(dto.price) || 0),
        sessionCount: Math.max(1, Number(dto.sessionCount)),
        validityDays: Math.max(1, Number(dto.validityDays) || 30),
        eligibleServices: (dto.eligibleServices || [])
          .map((item) => item.trim())
          .filter(Boolean),
      }),
    );
  }

  async listMine(user: RequestUser) {
    const memberships = await this.memberships.find({
      where: { guestEmail: user.email },
      order: { createdAt: "DESC" },
    });
    const today = new Date().toISOString().slice(0, 10);
    for (const item of memberships) {
      if (
        item.status === "active" &&
        (item.expiresAt < today || item.remainingSessions <= 0)
      ) {
        item.status = item.remainingSessions <= 0 ? "exhausted" : "expired";
        await this.memberships.save(item);
      }
    }
    return this.withDetails(memberships);
  }

  async issue(dto: CreateMembershipDto, user: RequestUser) {
    const salonId = this.requireSalon(user);
    await requireFeature(this.plans.manager,salonId,"memberships");
    const plan = await this.plans.findOne({
      where: { id: dto.planId, salonId, active: true },
    });
    if (!plan) throw new NotFoundException("Membership plan not found");
    const customer = await this.users.findOne({
      where: {
        email: dto.guestEmail.trim().toLowerCase(),
        role: UserRole.USER,
      },
    });
    if (!customer) throw new NotFoundException("Guest account not found");
    const start = dto.startsAt || new Date().toISOString().slice(0, 10);
    const expiry = new Date(`${start}T00:00:00Z`);
    expiry.setUTCDate(expiry.getUTCDate() + plan.validityDays);
    const membership = await this.memberships.save(
      this.memberships.create({
        salonId,
        customerId: customer.id,
        guestEmail: customer.email,
        planId: plan.id,
        amountPaid: Math.max(0, Number(dto.amountPaid ?? plan.price) || 0),
        totalSessions: plan.sessionCount,
        remainingSessions: plan.sessionCount,
        startsAt: start,
        expiresAt: expiry.toISOString().slice(0, 10),
        status: "active",
      }),
    );
    return (await this.withDetails([membership]))[0];
  }

  async update(id: string, dto: UpdateMembershipDto, user: RequestUser) {
    const salonId = this.requireSalon(user);
    const membership = await this.memberships.findOne({
      where: { id, salonId },
    });
    if (!membership) throw new NotFoundException("Membership not found");
    if (dto.amountPaid !== undefined)
      membership.amountPaid = Math.max(0, Number(dto.amountPaid) || 0);
    if (dto.remainingSessions !== undefined) {
      membership.remainingSessions = Math.max(
        0,
        Math.floor(Number(dto.remainingSessions) || 0),
      );
      if (membership.remainingSessions === 0) membership.status = "exhausted";
      else if (membership.status === "exhausted") membership.status = "active";
    }
    if (dto.expiresAt) membership.expiresAt = dto.expiresAt;
    if (dto.status === "cancelled") membership.status = "cancelled";
    if (dto.status === "active" && membership.remainingSessions > 0)
      membership.status = "active";
    return (
      await this.withDetails([await this.memberships.save(membership)])
    )[0];
  }

  async listSalonMembers(user: RequestUser) {
    const salonId = this.requireSalon(user);
    return this.withDetails(
      await this.memberships.find({
        where: { salonId },
        order: { createdAt: "DESC" },
      }),
    );
  }

  async use(id: string, dto: UseMembershipDto, user: RequestUser) {
    const salonId = this.requireSalon(user);
    const changed = await this.memberships.manager.transaction(
      async (manager) => {
        const lock = { mode: "pessimistic_write" as const };
        const visit = dto.appointmentId
          ? await manager.findOne(Appointment, {
              where: { id: dto.appointmentId, salonId },
              lock,
            })
          : null;
        const membership = await manager.findOne(Membership, {
          where: { id, salonId },
          lock,
        });
        if (!membership) throw new NotFoundException("Membership not found");
        if (
          dto.appointmentId &&
          (!visit ||
            visit.status !== "Completed" ||
            visit.guestEmail.toLowerCase() !== membership.guestEmail ||
            visit.service.trim() !== dto.service.trim() ||
            (await manager.existsBy(MembershipUsage, {
              appointmentId: visit.id,
            })))
        )
          throw new ConflictException(
            "Select an unused completed appointment for this customer",
          );
        const today = new Date().toISOString().slice(0, 10);
        if (today < membership.startsAt || today > membership.expiresAt)
          throw new ConflictException(
            "Membership is outside its validity period",
          );
        if (membership.status !== "active" || membership.remainingSessions < 1)
          throw new ConflictException(
            "This membership has no remaining sessions",
          );
        const plan = await manager.findOne(MembershipPlan, {
          where: { id: membership.planId, salonId, active: true },
        });
        if (!plan) throw new ConflictException("Inactive plan");
        if (
          plan?.eligibleServices?.length &&
          !plan.eligibleServices.some(
            (item) => item.toLowerCase() === dto.service.trim().toLowerCase(),
          )
        )
          throw new ConflictException(
            "This service is not included in the membership",
          );
        const sessionsUsed = Math.max(
          1,
          Math.floor(Number(dto.sessionsUsed) || 1),
        );
        if (membership.remainingSessions < sessionsUsed)
          throw new ConflictException(
            "This membership does not have enough remaining sessions",
          );
        membership.remainingSessions -= sessionsUsed;
        if (!membership.remainingSessions) membership.status = "exhausted";
        await manager.save(membership);
        await manager.save(
          manager.create(MembershipUsage, {
            membershipId: id,
            salonId,
            appointmentId: dto.appointmentId || null,
            service: dto.service.trim(),
            sessionsUsed,
            serviceCost: Math.max(0, Number(dto.serviceCost) || 0),
            usedByEmail: user.email,
          }),
        );
        return membership;
      },
    );
    return (await this.withDetails([changed]))[0];
  }

  async useForCompletedAppointment(
    appointment: {
      id: string;
      salonId: string;
      guestEmail: string;
      service: string;
      price: number;
    },
    requestedSessions = 1,
    manager: EntityManager,
  ) {
    const usages = manager.getRepository(MembershipUsage);
    const accounts = manager.getRepository(Membership);
    const alreadyUsed = await usages.findOne({
      where: { appointmentId: appointment.id },
    });
    if (alreadyUsed) return null;

    const today = new Date().toISOString().slice(0, 10);
    const memberships = await accounts.find({
      where: {
        salonId: appointment.salonId,
        guestEmail: appointment.guestEmail.toLowerCase(),
        status: "active",
      },
      order: { createdAt: "ASC", id: "ASC" },
      lock: { mode: "pessimistic_write" },
    });
    for (const membership of memberships) {
      if (
        membership.startsAt > today ||
        membership.expiresAt < today ||
        membership.remainingSessions < 1
      )
        continue;
      const plan = await manager
        .getRepository(MembershipPlan)
        .findOne({
          where: {
            id: membership.planId,
            salonId: appointment.salonId,
            active: true,
          },
        });
      const eligible = plan?.eligibleServices || [];
      if (
        eligible.length &&
        !eligible.some(
          (item) =>
            item.toLowerCase() === appointment.service.trim().toLowerCase(),
        )
      )
        continue;

      const sessionsUsed = Math.max(
        1,
        Math.floor(Number(requestedSessions) || 1),
      );
      if (membership.remainingSessions < sessionsUsed) continue;
      membership.remainingSessions -= sessionsUsed;
      if (!membership.remainingSessions) membership.status = "exhausted";
      await accounts.save(membership);
      await usages.save(
        usages.create({
          membershipId: membership.id,
          salonId: appointment.salonId,
          appointmentId: appointment.id,
          service: appointment.service.trim(),
          sessionsUsed,
          serviceCost: Math.max(0, Number(appointment.price) || 0),
          usedByEmail: appointment.guestEmail,
        }),
      );
      return membership;
    }
    return null;
  }
}
