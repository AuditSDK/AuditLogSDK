import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { PlatformStore } from "../platform/platform.store";
import { verifyPassword } from "../platform/crypto";
import {
  clearSessionCookie,
  setSessionCookie,
  signSession,
} from "./session";
import { SessionGuard, type AdminRequest } from "./session.guard";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/** Simple in-memory rate limit for login attempts. */
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return;
  }
  entry.count += 1;
  if (entry.count > 20) {
    throw new UnauthorizedException("Too many login attempts. Try again later.");
  }
}

@Controller("v1/admin")
export class AuthController {
  constructor(private readonly platform: PlatformStore) {}

  @Post("login")
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!(await this.platform.isSetupComplete())) {
      throw new BadRequestException("Setup is not complete");
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = req.ip ?? "unknown";
    checkRateLimit(`${ip}:${email}`);

    const admin = await this.platform.findAdminByEmail(email);
    if (!admin) {
      throw new UnauthorizedException("Invalid email or password");
    }
    const ok = await verifyPassword(parsed.data.password, admin.passwordHash);
    if (!ok) {
      throw new UnauthorizedException("Invalid email or password");
    }

    const token = signSession({
      sub: admin._id,
      email: admin.email,
      name: admin.name,
    });
    setSessionCookie(res, token);

    return {
      id: admin._id,
      email: admin.email,
      name: admin.name,
    };
  }

  @Post("logout")
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    clearSessionCookie(res);
    return { ok: true };
  }

  @Get("me")
  @UseGuards(SessionGuard)
  me(@Req() req: AdminRequest) {
    return {
      id: req.admin!.id,
      email: req.admin!.email,
      name: req.admin!.name,
    };
  }
}
