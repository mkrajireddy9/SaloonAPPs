import { Integrations2260000000000 } from "./database/migrations/2260000000000-Integrations";
import {Launch2250000000000} from "./database/migrations/2250000000000-Launch";
import {Operations2240000000000} from "./database/migrations/2240000000000-Operations";
import { Business2230000000000 } from "./database/migrations/2230000000000-Business";
import { SalonTransfers2220000000000 } from "./database/migrations/2220000000000-SalonTransfers";
import { TenantBookingSlots2210000000000 } from "./database/migrations/2210000000000-TenantBookingSlots";
import { SharedRateLimits2200000000000 } from "./database/migrations/2200000000000-SharedRateLimits";
import { AccountModule } from "./accounts/account.module";
import { AccountDeletion2190000000000 } from "./database/migrations/2190000000000-AccountDeletion";
import { productionProblems } from "./common/production-config";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Consultation } from "./consultations/consultation.entity";
import { ConsultationModule } from "./consultations/consultation.module";
import { Appointment } from "./appointments/appointment.entity";
import { AppointmentModule } from "./appointments/appointment.module";
import { AuthModule } from "./auth/auth.module";
import { User } from "./auth/user.entity";
import { Salon } from "./salon/salon.entity";
import { SalonModule } from "./salon/salon.module";
import { Passport } from "./passport/passport.entity";
import { PassportModule } from "./passport/passport.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { InitialSchema1710000000000 } from "./database/migrations/1710000000000-InitialSchema";
import { ConsultationImages1720000000000 } from "./database/migrations/1720000000000-ConsultationImages";
import { SalonHours1730000000000 } from "./database/migrations/1730000000000-SalonHours";
import { BookingCatalog1740000000000 } from "./database/migrations/1740000000000-BookingCatalog";
import { SeedServiceCatalog1750000000000 } from "./database/migrations/1750000000000-SeedServiceCatalog";
import { AiModule } from "./ai/ai.module";
import { Review } from "./reviews/review.entity";
import { ReviewModule } from "./reviews/review.module";
import { Reviews1760000000000 } from "./database/migrations/1760000000000-Reviews";
import { SalonBranches1770000000000 } from "./database/migrations/1770000000000-SalonBranches";
import { StylistProfiles1780000000000 } from "./database/migrations/1780000000000-StylistProfiles";
import { NotificationPreferences1790000000000 } from "./database/migrations/1790000000000-NotificationPreferences";
import { SalonTheme1800000000000 } from "./database/migrations/1800000000000-SalonTheme";
import { FlorenceHairSalonPriceList1810000000000 } from "./database/migrations/1810000000000-FlorenceHairSalonPriceList";
import { AppointmentBranches1820000000000 } from "./database/migrations/1820000000000-AppointmentBranches";
import { Payment } from "./payments/payment.entity";
import { PaymentModule } from "./payments/payment.module";
import { Notification } from "./notifications/notification.entity";
import { PushSubscription } from "./notifications/push-subscription.entity";
import { NotificationModule } from "./notifications/notification.module";
import { PaymentsNotifications1830000000000 } from "./database/migrations/1830000000000-PaymentsNotifications";
import { MediaAsset } from "./media/media.entity";
import { MediaModule } from "./media/media.module";
import { MediaAssets1840000000000 } from "./database/migrations/1840000000000-MediaAssets";
import { resolve } from "path";
import { CustomerModule } from "./customers/customer.module";
import { CustomerProfiles1850000000000 } from "./database/migrations/1850000000000-CustomerProfiles";
import { HealthModule } from "./health/health.module";
import { AuditLog } from "./audit/audit.entity";
import { AuditModule } from "./audit/audit.module";
import { AuditLogs1860000000000 } from "./database/migrations/1860000000000-AuditLogs";
import { AuthRecovery1870000000000 } from "./database/migrations/1870000000000-AuthRecovery";
import { PaymentMethod1880000000000 } from "./database/migrations/1880000000000-PaymentMethod";
import { NotificationIdempotency1890000000000 } from "./database/migrations/1890000000000-NotificationIdempotency";
import { CloudMedia1900000000000 } from "./database/migrations/1900000000000-CloudMedia";
import { BookingConcurrency1910000000000 } from "./database/migrations/1910000000000-BookingConcurrency";
import { NotificationPhone1920000000000 } from "./database/migrations/1920000000000-NotificationPhone";
import { Banner } from "./banners/banner.entity";
import { BannerModule } from "./banners/banner.module";
import { Banners1930000000000 } from "./database/migrations/1930000000000-Banners";
import { SalonProducts1950000000000 } from "./database/migrations/1950000000000-SalonProducts";
import { MultiSalonOwnership1960000000000 } from "./database/migrations/1960000000000-MultiSalonOwnership";
import { ConsultationSalon1970000000000 } from "./database/migrations/1970000000000-ConsultationSalon";
import { BannerSalon1980000000000 } from "./database/migrations/1980000000000-BannerSalon";
import { MediaSalon1990000000000 } from "./database/migrations/1990000000000-MediaSalon";
import { RemainingSalonOwnership2000000000000 } from "./database/migrations/2000000000000-RemainingSalonOwnership";
import { PushSubscriptions2020000000000 } from "./database/migrations/2020000000000-PushSubscriptions";
import { AdminApproval2030000000000 } from "./database/migrations/2030000000000-AdminApproval";
import { SalonTenantCode2040000000000 } from "./database/migrations/2040000000000-SalonTenantCode";
import { AppointmentReminderPreferences2010000000000 } from "./database/migrations/2010000000000-AppointmentReminderPreferences";
import {
  AiStyleSession,
  AiStyleRecommendation,
  AiGenerationJob,
  AiUsageLog,
} from "./ai/hairstyle.entity";
import { HairstyleModule } from "./ai/hairstyle.module";
import { AiHairstyle2050000000000 } from "./database/migrations/2050000000000-AiHairstyle";
import { PlatformAdminRole2060000000000 } from "./database/migrations/2060000000000-PlatformAdminRole";
import { SalonActiveAndRelations2070000000000 } from "./database/migrations/2070000000000-SalonActiveAndRelations";
import { AuditSalon2080000000000 } from "./database/migrations/2080000000000-AuditSalon";
import { UniqueSalonOwner2090000000000 } from "./database/migrations/2090000000000-UniqueSalonOwner";
import { TenantIntegrity2100000000000 } from "./database/migrations/2100000000000-TenantIntegrity";
import { MembershipModule } from "./memberships/membership.module";
import { Membership, MembershipPlan, MembershipUsage } from "./memberships/membership.entity";
import { Memberships2110000000000 } from "./database/migrations/2110000000000-Memberships";
import { Coupon } from "./rewards/coupon.entity";
import { Referral } from "./rewards/referral.entity";
import { RewardsModule } from "./rewards/rewards.module";
import { Rewards2120000000000 } from "./database/migrations/2120000000000-Rewards";
import { ReferralSalonScope2130000000000 } from "./database/migrations/2130000000000-ReferralSalonScope";
import { SalonReferralReward2140000000000 } from "./database/migrations/2140000000000-SalonReferralReward";
import { AppointmentCoupon2150000000000 } from "./database/migrations/2150000000000-AppointmentCoupon";
import { MobilePushNotifications2160000000000 } from "./database/migrations/2160000000000-MobilePushNotifications";
import { DevicePushToken } from "./notifications/device-push-token.entity";
import { UserNotification } from "./notifications/user-notification.entity";
import { WishlistModule } from "./wishlist/wishlist.module";
import { SalonWishlist } from "./wishlist/wishlist.entity";
import { SalonWishlists2170000000000 } from "./database/migrations/2170000000000-SalonWishlists";
import { SalonGallery2180000000000 } from "./database/migrations/2180000000000-SalonGallery";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        // Only the local npm dev script should load machine-specific overrides.
        ...(process.env.npm_lifecycle_event === "dev" &&
        (!process.env.NODE_ENV || process.env.NODE_ENV === "development")
          ? [resolve(__dirname, "../.env.development.local")]
          : []),
        resolve(__dirname, "../.env"),
        resolve(process.cwd(), ".env"),
        resolve(process.cwd(), "../.env"),
      ],
      validate: (values) => {
        if (values.NODE_ENV === "production") {
          const problems = productionProblems(values);
          if (problems.length) throw new Error(`Production configuration is incomplete: ${problems.join("; ")}`);
        }
        return values;
      },
    }),
    TypeOrmModule.forRoot({
      type: "postgres",
      url: process.env.DATABASE_URL,
      entities: [
        Consultation,
        Appointment,
        User,
        Salon,
        Passport,
        Review,
        Payment,
        Notification,
        PushSubscription,
        DevicePushToken,
        UserNotification,
        SalonWishlist,
        MediaAsset,
        AuditLog,
        Banner,
        AiStyleSession,
        AiStyleRecommendation,
        AiGenerationJob,
        AiUsageLog,
        MembershipPlan,
        Membership,
        MembershipUsage,
        Coupon,
        Referral,
      ],
      migrations: [
        InitialSchema1710000000000,
        ConsultationImages1720000000000,
        SalonHours1730000000000,
        BookingCatalog1740000000000,
        SeedServiceCatalog1750000000000,
        Reviews1760000000000,
        SalonBranches1770000000000,
        StylistProfiles1780000000000,
        NotificationPreferences1790000000000,
        SalonTheme1800000000000,
        FlorenceHairSalonPriceList1810000000000,
        AppointmentBranches1820000000000,
        PaymentsNotifications1830000000000,
        MediaAssets1840000000000,
        CustomerProfiles1850000000000,
        AuditLogs1860000000000,
        AuthRecovery1870000000000,
        PaymentMethod1880000000000,
        NotificationIdempotency1890000000000,
        CloudMedia1900000000000,
        BookingConcurrency1910000000000,
        NotificationPhone1920000000000,
        Banners1930000000000,
        SalonProducts1950000000000,
        MultiSalonOwnership1960000000000,
        ConsultationSalon1970000000000,
        BannerSalon1980000000000,
        MediaSalon1990000000000,
        RemainingSalonOwnership2000000000000,
        AppointmentReminderPreferences2010000000000,
        PushSubscriptions2020000000000,
        AdminApproval2030000000000,
        SalonTenantCode2040000000000,
        AiHairstyle2050000000000,
        PlatformAdminRole2060000000000,
        SalonActiveAndRelations2070000000000,
        AuditSalon2080000000000,
        UniqueSalonOwner2090000000000,
        TenantIntegrity2100000000000,
        Memberships2110000000000,
        Rewards2120000000000,
        ReferralSalonScope2130000000000,
        SalonReferralReward2140000000000,
        AppointmentCoupon2150000000000,
        MobilePushNotifications2160000000000,
        SalonWishlists2170000000000,
        SalonGallery2180000000000,
        AccountDeletion2190000000000,
        SharedRateLimits2200000000000,
        TenantBookingSlots2210000000000,
        SalonTransfers2220000000000,
        Business2230000000000,
        Operations2240000000000,
        Launch2250000000000,
        Integrations2260000000000,
      ],
      // Commit enum additions before later migrations use their new values.
      migrationsTransactionMode: "each",
      migrationsRun: true,
      synchronize: false,
    }),
    AccountModule,
    AuditModule,
    ConsultationModule,
    AppointmentModule,
    AuthModule,
    SalonModule,
    PassportModule,
    DashboardModule,
    AiModule,
    HairstyleModule,
    ReviewModule,
    PaymentModule,
    NotificationModule,
    MediaModule,
    CustomerModule,
    HealthModule,
    BannerModule,
    MembershipModule,
    RewardsModule,
    WishlistModule,
  ],
})
export class AppModule {}
