import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { AuthService } from "./auth.service";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}
  async canActivate(context: ExecutionContext) {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string }; user?: unknown }>();
    const header = request.headers.authorization;
    if (!header?.startsWith("Bearer "))
      throw new UnauthorizedException("Bearer token required");
    try {
      const payload = this.jwt.verify(header.slice(7));
      if (payload.type !== "access")
        throw new UnauthorizedException("Access token required");
      await this.auth.validateAccessSession(payload);
      // Both conventions are used by the existing controllers. Never let an
      // undefined customer id reach TypeORM, which can omit the predicate.
      request.user = { ...payload, id: payload.sub };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invalid or expired token");
    }
    const actor = request.user as { salonId?: string };
    if (
      actor.salonId &&
      context.switchToHttp().getRequest().path.startsWith("/ai/")
    )
      await this.auth.checkAI(actor.salonId);
    return true;
  }
}
