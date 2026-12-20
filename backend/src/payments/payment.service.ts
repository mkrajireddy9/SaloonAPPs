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
    return this.payments.find({
      where:
        isAdminRole(user.role)
          ? { salonId: user.salonId || undefined }
          : { guestEmail: user.email, salonId: user.salonId || undefined },
      order: { createdAt: "DESC" },
    });
  }

  async collectAtSalon(id: string, user: { role: UserRole; salonId?: string }) {
    if (user.role !== UserRole.ADMIN || !user.salonId)
      throw new ForbiddenException("Only the assigned salon can record collection");
    const result = await this.payments.manager.transaction(async manager => {
      const where = { id, salonId: user.salonId };
      const invoice = await manager.findOneBy(Payment, where);
      if (!invoice) throw new NotFoundException("Invoice not found");
      const lock = { mode: "pessimistic_write" as const };
      const appointment = await manager.findOne(Appointment, {
        where: { id: invoice.appointmentId, salonId: user.salonId }, lock,
      });
      const payment = await manager.findOne(Payment, { where, lock });
      if (!payment || payment.provider !== "pay_at_salon" || !appointment ||
          !["Confirmed", "Completed"].includes(appointment.status))
        throw new ConflictException("Confirm the visit before collecting payment");
      if (payment.status === "Paid") return { payment, changed: false };
      if (payment.status !== "Pending") throw new ConflictException("This invoice is closed");
      payment.status = "Paid";
      payment.paidAt = new Date();
      return { payment: await manager.save(payment), changed: true };
    });
    if (result.changed) await this.rewards.completeReferral(result.payment.guestEmail, result.payment.salonId);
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
      if (existing.appointmentId !== dto.appointmentId) throw new ConflictException("Invoice reference already used");
      return existing;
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
    const { discount } = await this.rewards.applyCoupon(dto.couponCode || appointment.couponCode || undefined, appointment.salonId, subtotal);
    const tax = Math.round(
      (subtotal - discount) * Number(process.env.PAYMENT_TAX_RATE || 0),
    );
    const total = subtotal - discount + tax;
    const paymentsEnabled = process.env.PAYMENTS_ENABLED === "true";
    const provider = paymentsEnabled
      ? process.env.PAYMENT_PROVIDER || "local"
      : "pay_at_salon";
    if (!paymentsEnabled) {
      return this.payments.manager.transaction(async manager => {
        const visit = await manager.findOne(Appointment, {
          where: { id: appointment.id, salonId: appointment.salonId },
          lock: { mode: "pessimistic_write" },
        });
        if (!visit || ["Cancelled", "Rejected"].includes(visit.status) ||
            visit.price !== appointment.price || visit.guestEmail !== appointment.guestEmail)
          throw new ConflictException("The appointment changed. Refresh your bookings.");
        const invoice = await manager.findOne(Payment, {
          where: { appointmentId: visit.id, salonId: visit.salonId },
          order: { createdAt: "DESC" },
        });
        if (invoice && invoice.status !== "Failed") {
          this.canAccess(invoice, user);
          return invoice;
        }
        return manager.save(manager.create(Payment, {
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
        }));
      });
    }
    const localMode = provider === "local" || provider === "pay_at_salon";
    if (provider === "razorpay") {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)
        throw new ConflictException("Razorpay is not configured on the server");
      const razorpayReceipt = `halo_${appointment.id.slice(0, 8)}_${Date.now()}`;
      const response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          amount: Math.round(total * 100),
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
      const payment = await this.payments.save(
        this.payments.create({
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
          invoiceNumber: `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-8)}`,
          paidAt: null,
          refundedAt: null,
        }),
      );
      return {
        payment,
        razorpay: {
          keyId: process.env.RAZORPAY_KEY_ID,
          orderId: order.id,
          amount: Math.round(total * 100),
          currency: "INR",
        },
      };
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
        status: paymentStatus,
        invoiceNumber: `INV-${new Date().getFullYear()}-${Date.now().toString().slice(-8)}`,
        paidAt: paymentStatus === "Paid" ? new Date() : null,
        refundedAt: null,
      }),
    );
    if (paymentStatus === "Paid") await this.rewards.completeReferral(appointment.guestEmail, appointment.salonId);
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
      where: { providerPaymentId: dto.razorpayOrderId },
    });
    if (!payment)
      throw new NotFoundException("Razorpay payment order not found");
    this.canAccess(payment, user);
    const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest("hex");
    if (expected !== dto.razorpaySignature)
      throw new UnauthorizedException("Razorpay payment signature is invalid");
    payment.providerPaymentId = dto.razorpayPaymentId;
    payment.status = "Paid";
    payment.paidAt = new Date();
    const saved = await this.payments.save(payment);
    if (saved.status === "Paid") await this.rewards.completeReferral(saved.guestEmail, saved.salonId);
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
    if (!secret || !body || !this.secretsMatch(signature, createHmac("sha256", secret).update(body).digest("hex")))
      throw new UnauthorizedException("Invalid Razorpay webhook signature");
    const event = JSON.parse(body.toString("utf8"));
    let dto: PaymentWebhookDto;
    if (event.event === "refund.processed") {
      const refund = event.payload?.refund?.entity;
      if (!refund?.payment_id || refund.status !== "processed")
        throw new ConflictException("Invalid refund event");
      const payment = await this.payments.findOne({ where: { providerPaymentId: refund.payment_id } });
      if (!payment || payment.provider !== "razorpay" || refund.amount !== Math.round(payment.total * 100))
        throw new ConflictException("Refund does not match the full payment");
      dto = { providerPaymentId: refund.payment_id, status: "refunded" };
    } else if (event.event === "payment.captured") {
      const entity = event.payload?.payment?.entity;
      if (!entity?.id || !entity.order_id || entity.status !== "captured")
        throw new ConflictException("Invalid payment event");
      const payment = await this.payments.findOne({ where: [{ providerPaymentId: entity.order_id }, { providerPaymentId: entity.id }] });
      if (!payment || payment.provider !== "razorpay" || entity.amount !== Math.round(payment.total * 100) || entity.currency !== payment.currency)
        throw new ConflictException("Payment event does not match the order");
      if (payment.status === "Refunded") return { received: true };
      payment.providerPaymentId = entity.id;
      payment.status = "Paid";
      payment.paidAt = payment.paidAt || new Date();
      const saved = await this.payments.save(payment);
      await this.rewards.completeReferral(saved.guestEmail, saved.salonId);
      return saved;
    } else return { received: true };
    return this.applyWebhook(dto);
  }

  private async applyWebhook(dto: PaymentWebhookDto) {
    const payment = await this.payments.findOne({
      where: { providerPaymentId: dto.providerPaymentId },
    });
    if (!payment) throw new NotFoundException("Payment not found");
    if (payment.status === "Refunded" || (payment.status === "Paid" && dto.status === "failed")) return payment;
    payment.status =
      dto.status === "paid"
        ? "Paid"
        : dto.status === "refunded"
          ? "Refunded"
          : "Failed";
    if (payment.status === "Paid")
      payment.paidAt = payment.paidAt || new Date();
    if (payment.status === "Refunded") payment.refundedAt = new Date();
    const saved = await this.payments.save(payment);
    if (saved.status === "Paid") await this.rewards.completeReferral(saved.guestEmail, saved.salonId);
    return saved;
  }

  async refund(id: string, dto: RefundPaymentDto, salonId?: string) {
    const payment = await this.payments.findOne({
      where: { id, ...(salonId ? { salonId } : {}) },
    });
    if (!payment) throw new NotFoundException("Payment not found");
    if (payment.status !== "Paid")
      throw new ConflictException("Only paid payments can be refunded");
    if (payment.provider === "razorpay") {
      if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET || !payment.providerPaymentId)
        throw new ConflictException("Razorpay refunds are not configured");
      const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(payment.providerPaymentId)}/refund`, {
        method: "POST",
        headers: {
          authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64")}`,
          "content-type": "application/json",
          "X-Refund-Idempotency": `halo-refund-${payment.id}`,
        },
        // Keep the payload stable across retries, including when a reason changes.
        body: JSON.stringify({ amount: Math.round(payment.total * 100) }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new ConflictException("Razorpay could not refund the payment. Retry safely or check the provider dashboard.");
      const refund = await response.json() as { id?: string; status?: string; payment_id?: string; amount?: number };
      if (!refund.id || refund.payment_id !== payment.providerPaymentId || refund.amount !== Math.round(payment.total * 100))
        throw new ConflictException("Invalid refund response from Razorpay");
      if (refund.status === "pending") return { ...payment, refundStatus: "pending", refundId: refund.id };
      if (refund.status !== "processed") throw new ConflictException("The provider has not completed the refund");
    } else if (payment.provider !== "local" && payment.provider !== "pay_at_salon") {
      throw new ConflictException("Refunds for this provider must be processed through its dashboard");
    }
    payment.status = "Refunded";
    payment.refundedAt = new Date();
    return this.payments.save(payment);
  }
}
