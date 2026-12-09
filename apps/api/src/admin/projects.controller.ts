import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { PlatformStore } from "../platform/platform.store";
import { normalizeScopes } from "../platform/crypto";
import { SessionGuard, type AdminRequest } from "./session.guard";

const projectSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(64).optional(),
  description: z.string().max(500).optional(),
  industry: z.string().max(120).optional(),
  website: z.string().max(300).optional(),
});

const createKeySchema = z.object({
  name: z.string().min(1).max(120),
  scopes: z
    .array(z.enum(["ingest", "query", "verify"]))
    .min(1)
    .default(["ingest"]),
});

@Controller("v1/admin/projects")
@UseGuards(SessionGuard)
export class ProjectsController {
  constructor(private readonly platform: PlatformStore) {}

  @Get()
  async list() {
    const projects = await this.platform.listProjects();
    return {
      items: projects.map((p) => ({
        id: p._id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        industry: p.industry,
        website: p.website,
        createdAt: p.createdAt,
      })),
    };
  }

  @Post()
  async create(@Body() body: unknown, @Req() req: AdminRequest) {
    const parsed = projectSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const project = await this.platform.createProject({
      ...parsed.data,
      createdByAdminId: req.admin!.id,
    });
    return {
      id: project._id,
      name: project.name,
      slug: project.slug,
      description: project.description,
      industry: project.industry,
      website: project.website,
      createdAt: project.createdAt,
    };
  }

  @Get(":id/keys")
  async listKeys(@Param("id") id: string) {
    const project = await this.platform.findProject(id);
    if (!project) throw new NotFoundException("Project not found");
    const keys = await this.platform.listKeys(id);
    return { items: keys };
  }

  @Post(":id/keys")
  async createKey(
    @Param("id") id: string,
    @Body() body: unknown,
    @Req() req: AdminRequest,
  ) {
    const project = await this.platform.findProject(id);
    if (!project) throw new NotFoundException("Project not found");

    const parsed = createKeySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }

    const scopes = normalizeScopes(parsed.data.scopes);
    if (scopes.length === 0) {
      throw new BadRequestException("At least one valid scope is required");
    }

    const kind = scopes.includes("ingest") && !scopes.includes("query")
      ? "ingest"
      : scopes.includes("query") && !scopes.includes("ingest")
        ? "query"
        : "live";

    const key = await this.platform.createKey({
      projectId: id,
      name: parsed.data.name,
      scopes,
      createdByAdminId: req.admin!.id,
      kind,
    });

    return {
      id: key.id,
      projectId: key.projectId,
      name: key.name,
      keyPrefix: key.keyPrefix,
      scopes: key.scopes,
      createdAt: key.createdAt,
      secret: key.secret,
    };
  }

  @Post(":id/keys/:keyId/revoke")
  async revokeKey(
    @Param("id") id: string,
    @Param("keyId") keyId: string,
  ) {
    const project = await this.platform.findProject(id);
    if (!project) throw new NotFoundException("Project not found");
    const key = await this.platform.revokeKey(id, keyId);
    if (!key) throw new NotFoundException("API key not found or already revoked");
    return key;
  }
}
