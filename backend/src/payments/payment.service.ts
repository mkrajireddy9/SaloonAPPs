import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { randomUUID, createHmac, timingSafeEqual } from "crypto";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Appointment } from "../appointments/appointment.entity";
import { isAdminRole, UserRole } from "../auth/user.entity";
import {
  CollectionDto,
  CreatePaymentDto,
  PaymentWebhookDto,
  RefundPaymentDto,
  VerifyRazorpayPaymentDto,
} from "./payment.dto";
import { Payment } from "./payment.entity";
import { RewardsService } from "../rewards/rewards.service";

@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    private readonly rewards: RewardsService,
  ) {}

  private canAccess(
    payment: Payment,
    user: { email: string; role: UserRole; salonId?: string },
  ) {
    if (
      isAdminRole(user.role) &&
      user.salonId &&
      payment.salonId !== user.salonId
    )
      throw new ForbiddenException("You cannot access this payment");
    if (!isAdminRole(user.role) && payment.guestEmail !== user.email)
      throw new ForbiddenException("You cannot access this payment");
  }

  async list(user: { email: string; role: UserRole; salonId?: string }) {
    const rows = await this.payments.find({
      where: isAdminRole(user.role)
        ? { salonId: user.salonId || undefined }
        : { guestEmail: user.email, salonId: user.salonId || undefined },
      order: { createdAt: "DESC" },
    });
    const entries = rows.length
      ? await this.payments.query(
          "SELECT id,payment,amount,reason,recorded FROM halo_entries WHERE payment=ANY($1::uuid[]) ORDER BY recorded",
          [rows.map((p) => p.id)],
        )
      : [];
    return rows.map((row) => ({
      ...row,
      entries: entries.filter((entry: any) => entry.payment === row.id),
    }));
  }

  async checkout(order: string) {
    if (!/^order_[A-Za-z0-9]+$/.test(order)) throw new NotFoundException();
    const invoice = await this.payments.findOneBy({
      provider: "razorpay",
      providerPaymentId: order,
      status: "Pending",
      received: 0,
    });
    if (!invoice || !process.env.RAZORPAY_KEY_ID) throw new NotFoundException();
    if (
      !(await this.appointments.existsBy({
        id: invoice.appointmentId,
        salonId: invoice.salonId,
        status: "Confirmed",
      })) &&
      !(await this.appointments.existsBy({
        id: invoice.appointmentId,
        salonId: invoice.salonId,
        status: "Completed",
      })) &&
      !(await this.appointments.existsBy({
        id: invoice.appointmentId,
        salonId: invoice.salonId,
        status: "Requested",
      }))
    )
      throw new ConflictException("Appointment cancelled");
    return {
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: order,
      amount: 100 * (invoice.orderAmount ?? invoice.total),
      currency: "INR",
    };
  }
  private async resume(invoice: Payment) {
    if (
      invoice.provider === "razorpay" &&
      invoice.status === "Pending" &&
      !invoice.received &&
      invoice.providerPaymentId
    )
      return {
        payment: invoice,
        razorpay: await this.checkout(invoice.providerPaymentId),
      };
    return invoice;
  }

  async collectAtSalon(
    id: string,
    user: { id: string; role: UserRole; salonId?: string },
    dto: CollectionDto = {},
  ) {
    if (user.role !== UserRole.ADMIN || !user.salonId)
      throw new ForbiddenException(
        "Only the assigned salon can record collection",
      );
    const result = await this.payments.manager.transaction(async (manager) => {
      const where = { id, salonId: user.salonId };
      const invoice = await manager.findOneBy(Payment, where);
      if (!invoice) throw new NotFoundException("Invoice not found");
      const lock = { mode: "pessimistic_write" as const };
      const appointment = await manager.findOne(Appointment, {
        where: { id: invoice.appointmentId, salonId: user.salonId },
        lock,
      });
      const payment = await manager.findOne(Payment, { where, lock });
      if (
        !payment ||
        !appointment ||
        payment.paymentMethod !== "PAY_AT_SALON" ||
        (!dto.correction &&
          !["Confirmed", "Completed"].includes(appointment.status))
      )
        throw new ConflictException(
          "Confirm the visit before collecting payment",
        );
      if (payment.refundPending)
        throw new ConflictException("A refund is pending");
      if (payment.status === "Paid" && !dto.correction && dto.amount == null)
        return { payment, changed: false };
      if (
        !["Pending", "Paid"].includes(payment.status) ||
        ((dto.amount != null || dto.correction) &&
          dto.expected !== payment.received)
      )
        throw new ConflictException("Refresh this invoice before posting");
      const amount = dto.amount ?? payment.total - payment.received;
      const delta = dto.correction ? -amount : amount;
      const next = payment.received + delta;
      if (
        next > payment.total ||
        next < (payment.orderAmount || 0) ||
        (!amount && payment.total > 0) ||
        (dto.correction && !dto.correction.trim())
      )
        throw new ConflictException(
          "Check amount against cash received and outstanding balance",
        );
      await manager.query(
        "INSERT INTO halo_entries(id,payment,actor,amount,reason) VALUES($1,$2,$3,$4,$5)",
        [
          randomUUID(),
          id,
          user.id,
          delta,
          dto.correction || "Salon collection",
        ],
      );
      payment.received = next;
      payment.status = next === payment.total ? "Paid" : "Pending";
      payment.paidAt = payment.status === "Paid" ? new Date() : null;
      return { payment: await manager.save(payment), changed: true };
    });
    if (result.changed && result.payment.status === "Paid")
      await this.rewards.completeReferral(
        result.payment.guestEmail,
        result.payment.salonId,
      );
    return result.payment;
  }

  async create(
    dto: CreatePaymentDto,
    user: { email: string; role: UserRole; salonId?: string },
  ) {
    const existing = await this.payments.findOne({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      this.canAccess(existing, user);
      if (existing.appointmentId !== dto.appointmentId)
        throw new ConflictException("Invoice reference already used");
      return this.resume(existing);
    }
    const appointment = await this.appointments.findOne({
      where: {
        id: dto.appointmentId,
        ...(isAdminRole(user.role) && user.salonId
          ? { salonId: user.salonId }
          : {}),
      },
    });
    if (!appointment) throw new NotFoundException("Appointment not found");
    if (!isAdminRole(user.role) && appointment.guestEmail !== user.email)
      throw new ForbiddenException("You cannot pay for this appointment");
    if (["Cancelled", "Rejected"].includes(appointment.status))
      throw new ConflictException("Cancelled appointments cannot be paid");
    const subtotal = Math.max(0, Number(appointment.price || 0));
    // Discounts must come from the server-side appointment/catalog state, never from the client payload.
    const { discount } = await this.rewards.applyCoupon(
      dto.couponCode || appointment.couponCode || undefined,
      appointment.salonId,
      subtotal,
    );
    const tax = Math.round(
      (subtotal - discount) * Number(process.env.PAYMENT_TAX_RATE || 0),
    );
    const total = subtotal - discount + tax;
    const paymentsEnabled = process.env.PAYMENTS_ENABLED === "true";
    const provider = paymentsEnabled
      ? process.env.PAYMENT_PROVIDER || "local"
      : "pay_at_salon";
    if (!paymentsEnabled) {
      return this.payments.manager.transaction(async (manager) => {
        const visit = await manager.findOne(Appointment, {
          where: { id: appointment.id, salonId: appointment.salonId },
          lock: { mode: "pessimistic_write" },
        });
        if (
          !visit ||
          ["Cancelled", "Rejected"].includes(visit.status) ||
          visit.price !== appointment.price ||
          visit.guestEmail !== appointment.guestEmail
        )
          throw new ConflictException(
            "The appointment changed. Refresh your bookings.",
          );
        const invoice = await manager.findOne(Payment, {
          where: { appointmentId: visit.id, salonId: visit.salonId },
          order: { createdAt: "DESC" },
        });
        if (invoice && invoice.status !== "Failed") {
          this.canAccess(invoice, user);
          return invoice;
        }
        return manager.save(
          manager.create(Payment, {
            salonId: appointment.salonId,
            appointmentId: appointment.id,
            guestEmail: appointment.guestEmail,
            provider,
            paymentMethod: "PAY_AT_SALON",
            providerPaymentId: null,
            idempotencyKey: dto.idempotencyKey,
            currency: "INR",
            subtotal,
            discount,
            tax,
            total,
            status: "Pending",
            invoiceNumber: `INV-${new Date().getFullYear()}-${randomUUID().slice(0, 12)}`,
            paidAt: null,
            refundedAt: null,
          }),
        );
      });
    }
    const localMode = provider === "local" || provider === "pay_at_salon";
    if (provider === "razorpay") {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
        throw new ConflictException("Razorpay is not configured on the server");
      return this.payments.manager.transaction(async (manager) => {
        const visit = await manager.findOne(Appointment, {
          where: { id: appointment.id, salonId: appointment.salonId },
          lock: { mode: "pessimistic_write" },
        });
        if (
          !visit ||
          visit.status === "Cancelled" ||
          visit.price !== appointment.price ||
          visit.guestEmail !== appointment.guestEmail
        )
          throw new ConflictException("Visit changed");
        const prior = await manager.findOne(Payment, {
          where: { appointmentId: visit.id, salonId: visit.salonId },
          order: { createdAt: "DESC" },
        });
        if (prior && prior.status !== "Failed") {
          this.canAccess(prior, user);
          return this.resume(prior);
        }
        const amount = dto.advance ?? total;
        if (amount < 1 || amount > total)
          throw new ConflictException("Advance exceeds invoice");
        const razorpayReceipt = `halo_${appointment.id.slice(0, 8)}_${Date.now()}`;
        const response = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            amount: Math.round(amount * 100),
            currency: "INR",
            receipt: razorpayReceipt,
            notes: {
              appointmentId: appointment.id,
              idempotencyKey: dto.idempotencyKey,
            },
          }),
        });
        if (!response.ok) {
          const providerBody = await response.text();
          throw new ConflictException(
            `Razorpay could not create the payment order (${response.status}): ${providerBody.slice(0, 180)}`,
          );
        }
        const order = (await response.json()) as { id: string };
        const payment = await manager.save(
          manager.create(Payment, {
            orderAmount: amount,
            salonId: appointment.salonId,
            appointmentId: appointment.id,
            guestEmail: appointment.guestEmail,
            provider,
            paymentMethod: "ONLINE",
            providerPaymentId: order.id,
            idempotencyKey: dto.idempotencyKey,
            currency: "INR",
            subtotal,
            discount,
            tax,
            total,
            status: "Pending",
            invoiceNumber: `INV-${new Date().getFullYear()}-${randomUUID().slice(0, 12)}`,
            paidAt: null,
            refundedAt: null,
          }),
        );
        return {
          payment,
          razorpay: {
            keyId: process.env.RAZORPAY_KEY_ID,
            orderId: order.id,
            amount: Math.round(amount * 100),
            currency: "INR",
          },
        };
      });
    }
    let providerPaymentId = `${localMode ? "pi_local_" : "pi_pending_"}${Date.now()}`;
    let paymentStatus: Payment["status"] = localMode ? "Paid" : "Pending";
    if (!localMode && process.env.PAYMENT_PROVIDER_URL) {
      const response = await fetch(process.env.PAYMENT_PROVIDER_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.PAYMENT_PROVIDER_SECRET
            ? { authorization: `Bearer ${process.env.PAYMENT_PROVIDER_SECRET}` }
            : {}),
        },
        body: JSON.stringify({
          amount: total,
          currency: "INR",
          idempotencyKey: dto.idempotencyKey,
          appointmentId: appointment.id,
        }),
      });
      if (!response.ok)
        throw new ConflictException(
          "Payment provider could not create the payment intent",
        );
      const result = (await response.json()) as {
        id?: string;
        status?: string;
      };
      providerPaymentId = result.id || providerPaymentId;
      paymentStatus = result.status === "paid" ? "Paid" : "Pending";
    }
    const saved = await this.payments.save(
      this.payments.create({
        salonId: appointment.salonId,
        appointmentId: appointment.id,
        guestEmail: appointment.guestEmail,
        provider,
        paymentMethod: "ONLINE",
        providerPaymentId,
        idempotencyKey: dto.idempotencyKey,
        currency: "INR",
        subtotal,
        discount,
        tax,
        total,
        received: paymentStatus === "Paid" ? total : 0,
        status: paymentStatus,
        invoiceNumber: `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-8)}`,
        paidAt: paymentStatus === "Paid" ? new Date() : null,
        refundedAt: null,
      }),
    );
    if (paymentStatus === "Paid")
      await this.rewards.completeReferral(
        appointment.guestEmail,
        appointment.salonId,
      );
    return saved;
  }

  async verifyRazorpay(
    dto: VerifyRazorpayPaymentDto,
    user: { email: string; role: UserRole; salonId?: string },
  ) {
    if (!process.env.RAZORPAY_KEY_SECRET)
      throw new UnauthorizedException(
        "Razorpay is not configured on the server",
      );
    const payment = await this.payments.findOne({
      where: [
        { providerPaymentId: dto.razorpayOrderId, provider: "razorpay" },
        { providerPaymentId: dto.razorpayPaymentId, provider: "razorpay" },
      ],
    });
    if (!payment)
      throw new NotFoundException("Razorpay payment order not found");
    this.canAccess(payment, user);
    const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest("hex");
    if (!this.secretsMatch(dto.razorpaySignature, expected))
      throw new UnauthorizedException("Razorpay payment signature is invalid");
    if (
      payment.providerPaymentId === dto.razorpayPaymentId &&
      (payment.received || payment.status === "Refunded")
    )
      return payment;
    // A signed checkout response alone does not prove capture.
    const response = await fetch(
      "https://api.razorpay.com/v1/payments/" +
        encodeURIComponent(dto.razorpayPaymentId),
      {
        headers: {
          authorization:
            "Basic " +
            Buffer.from(
              process.env.RAZORPAY_KEY_ID +
                ":" +
                process.env.RAZORPAY_KEY_SECRET,
            ).toString("base64"),
        },
        signal: AbortSignal.timeout(12000),
      },
    );
    if (!response.ok)
      throw new ConflictException("Awaiting payment verification");
    const entity = (await response.json()) as any;
    if (
      entity.status !== "captured" ||
      entity.id !== dto.razorpayPaymentId ||
      entity.order_id !== dto.razorpayOrderId ||
      entity.currency !== payment.currency ||
      entity.amount !== (payment.orderAmount ?? payment.total) * 100
    )
      throw new ConflictException(
        "Awaiting capture. Refresh payment history shortly.",
      );
    return this.capture(payment, entity.id);
  }
  private async capture(payment: Payment, providerId: string) {
    const saved = await this.payments.manager.transaction(async (m) => {
      const row = await m.findOneOrFail(Payment, {
        where: { id: payment.id },
        lock: { mode: "pessimistic_write" },
      });
      if (
        row.status !== "Pending" ||
        row.received ||
        row.provider !== "razorpay"
      )
        return row;
      row.providerPaymentId = providerId;
      row.received = row.orderAmount ?? row.total;
      if (row.received === row.total) {
        row.status = "Paid";
        row.paidAt = new Date();
      } else row.paymentMethod = "PAY_AT_SALON";
      await m.query(
        "INSERT INTO halo_entries(id,payment,amount,reason) VALUES($1,$2,$3,'Razorpay capture')",
        [randomUUID(), row.id, row.received],
      );
      return m.save(row);
    });
    if (saved.status === "Paid")
      await this.rewards.completeReferral(saved.guestEmail, saved.salonId);
    return saved;
  }

  async webhook(dto: PaymentWebhookDto, secret?: string) {
    if (
      !process.env.PAYMENT_WEBHOOK_SECRET ||
      !this.secretsMatch(secret, process.env.PAYMENT_WEBHOOK_SECRET)
    )
      throw new UnauthorizedException("Invalid payment webhook secret");
    return this.applyWebhook(dto);
  }

  private secretsMatch(actual: string | undefined, expected: string) {
    if (!actual) return false;
    const left = Buffer.from(actual);
    const right = Buffer.from(expected);
    return left.length === right.length && timingSafeEqual(left, right);
  }

  async razorpayWebhook(body: Buffer | undefined, signature?: string) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (
      !secret ||
      !body ||
      !this.secretsMatch(
        signature,
        createHmac("sha256", secret).update(body).digest("hex"),
      )
    )
      throw new UnauthorizedException("Invalid Razorpay webhook signature");
    const event = JSON.parse(body.toString("utf8"));
    let dto: PaymentWebhookDto;
    if (event.event === "refund.processed") {
      const refund = event.payload?.refund?.entity;
      if (!refund?.payment_id || refund.status !== "processed")
        throw new ConflictException("Invalid refund event");
      const payment = await this.payments.findOne({
        where: { providerPaymentId: refund.payment_id },
      });
      if (
        !payment ||
        payment.provider !== "razorpay" ||
        refund.amount !==
          Math.round((payment.orderAmount ?? payment.total) * 100)
      )
        throw new ConflictException("Refund does not match the full payment");
      if (payment.orderAmount && payment.received > payment.orderAmount)
        throw new ConflictException(
          "Reconcile the salon collection before applying this online refund",
        );
      dto = { providerPaymentId: refund.payment_id, status: "refunded" };
    } else if (event.event === "payment.captured") {
      const entity = event.payload?.payment?.entity;
      if (!entity?.id || !entity.order_id || entity.status !== "captured")
        throw new ConflictException("Invalid payment event");
      const payment = await this.payments.findOne({
        where: [
          { providerPaymentId: entity.order_id },
          { providerPaymentId: entity.id },
        ],
      });
      if (
        !payment ||
        payment.provider !== "razorpay" ||
        entity.amount !==
          Math.round((payment.orderAmount ?? payment.total) * 100) ||
        entity.currency !== payment.currency
      )
        throw new ConflictException("Payment event does not match the order");
      if (payment.status === "Refunded") return { received: true };
      return this.capture(payment, entity.id);
    } else return { received: true };
    return this.applyWebhook(dto);
  }

  private async applyWebhook(dto: PaymentWebhookDto) {
    const payment = await this.payments.findOne({
      where: { providerPaymentId: dto.providerPaymentId },
    });
    if (!payment) throw new NotFoundException("Payment not found");
    if (
      payment.status === "Refunded" ||
      (payment.status === "Paid" && dto.status === "failed")
    )
      return payment;
    payment.status =
      dto.status === "paid"
        ? "Paid"
        : dto.status === "refunded"
          ? "Refunded"
          : "Failed";
    if (payment.status === "Paid")
      payment.paidAt = payment.paidAt || new Date();
    if (payment.status === "Paid") payment.received = payment.total;
    if (payment.status === "Refunded") {
      payment.refundPending = false;
      payment.refundedAt = new Date();
      payment.received = 0;
    }
    const saved = await this.payments.save(payment);
    if (saved.status === "Paid")
      await this.rewards.completeReferral(saved.guestEmail, saved.salonId);
    return saved;
  }

  async refund(id: string, dto: RefundPaymentDto, salonId?: string) {
    return this.payments.manager.transaction(async (m) => {
      const payment = await m.findOne(Payment, {
        where: { id, ...(salonId ? { salonId } : {}) },
        lock: { mode: "pessimistic_write" },
      });
      if (!payment) throw new NotFoundException("Payment not found");
      payment.refundReason = dto.reason?.trim().slice(0, 160) || "Refund";
      if (
        payment.provider === "razorpay" &&
        payment.received > (payment.orderAmount ?? payment.total)
      )
        throw new ConflictException("Reverse the salon collection first");
      if (
        payment.status !== "Paid" &&
        !(payment.status === "Pending" && payment.received > 0)
      )
        throw new ConflictException("Only paid payments can be refunded");
      if (payment.provider === "razorpay") {
        if (
          !process.env.RAZORPAY_KEY_ID ||
          !process.env.RAZORPAY_KEY_SECRET ||
          !payment.providerPaymentId
        )
          throw new ConflictException("Razorpay refunds are not configured");
        const response = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.providerPaymentId)}/refund`,
          {
            method: "POST",
            headers: {
              authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
              "content-type": "application/json",
              "X-Refund-Idempotency": `halo-refund-${payment.id}`,
            },
            // Keep the payload stable across retries, including when a reason changes.
            body: JSON.stringify({
              amount: Math.round((payment.orderAmount ?? payment.total) * 100),
            }),
            signal: AbortSignal.timeout(15000),
          },
        );
        if (!response.ok)
          throw new ConflictException(
            "Razorpay could not refund the payment. Retry safely or check the provider dashboard.",
          );
        const refund = (await response.json()) as {
          id?: string;
          status?: string;
          payment_id?: string;
          amount?: number;
        };
        if (
          !refund.id ||
          refund.payment_id !== payment.providerPaymentId ||
          refund.amount !==
            Math.round((payment.orderAmount ?? payment.total) * 100)
        )
          throw new ConflictException("Invalid refund response from Razorpay");
        if (refund.status === "pending") {
          payment.refundPending = true;
          await m.save(payment);
          return { ...payment, refundStatus: "pending", refundId: refund.id };
        }
        if (refund.status !== "processed")
          throw new ConflictException(
            "The provider has not completed the refund",
          );
      } else if (
        payment.provider !== "local" &&
        payment.provider !== "pay_at_salon"
      ) {
        throw new ConflictException(
          "Refunds for this provider must be processed through its dashboard",
        );
      }
      payment.refundPending = false;
      payment.received = 0;
      payment.status = "Refunded";
      payment.refundedAt = new Date();
      return m.save(payment);
    });
  }
}
