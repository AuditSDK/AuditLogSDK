import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Post,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { PlatformStore } from "../platform/platform.store";
import { setSessionCookie, signSession } from "./session";

const setupSchema = z.object({
  project: z.object({
    name: z.string().min(1).max(120),
    slug: z.string().min(1).max(64).optional(),
    description: z.string().max(500).optional(),
    industry: z.string().max(120).optional(),
    website: z.string().max(300).optional(),
  }),
  admin: z.object({
    name: z.string().min(1).max(120),
    email: z.string().email().max(200),
    password: z.string().min(8).max(200),
  }),
});

@Controller("v1/admin/setup")
export class SetupController {
  constructor(private readonly platform: PlatformStore) {}

  @Get("status")
  async status() {
    return { completed: await this.platform.isSetupComplete() };
  }

  @Post()
  async complete(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (await this.platform.isSetupComplete()) {
      throw new ConflictException("Setup already completed");
    }

    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }

    const result = await this.platform.completeSetup(parsed.data);
    if (!result) {
      throw new ConflictException("Setup already completed");
    }

    const token = signSession({
      sub: result.admin.id,
      email: result.admin.email,
      name: result.admin.name,
    });
    setSessionCookie(res, token);

    return {
      admin: result.admin,
      project: {
        id: result.project._id,
        name: result.project.name,
        slug: result.project.slug,
        description: result.project.description,
        industry: result.project.industry,
        website: result.project.website,
        createdAt: result.project.createdAt,
      },
      keys: result.keys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        scopes: k.scopes,
        secret: k.secret,
        createdAt: k.createdAt,
      })),
    };
  }
}
