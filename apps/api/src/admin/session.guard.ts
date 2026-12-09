import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { PlatformStore } from "../platform/platform.store";
import {
  readSessionCookie,
  verifySession,
  type SessionPayload,
} from "./session";

export type AdminRequest = Request & {
  admin?: SessionPayload & { id: string };
};

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly platform: PlatformStore) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    const token = readSessionCookie(req);
    if (!token) {
      throw new UnauthorizedException("Not authenticated");
    }
    const payload = verifySession(token);
    if (!payload) {
      throw new UnauthorizedException("Invalid session");
    }
    const admin = await this.platform.findAdminById(payload.sub);
    if (!admin) {
      throw new UnauthorizedException("Admin not found");
    }
    req.admin = {
      id: admin._id,
      sub: admin._id,
      email: admin.email,
      name: admin.name,
    };
    return true;
  }
}
