import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { config } from "../config";
import { PlatformStore } from "../platform/platform.store";
import {
  readSessionCookie,
  verifySession,
} from "../admin/session";
import { SCOPES_KEY } from "./scopes.decorator";
import type { AuthContext } from "./auth.types";

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly platform: PlatformStore,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<
      Request & { auth?: AuthContext }
    >();

    const required =
      this.reflector.getAllAndOverride<Array<"ingest" | "query" | "verify">>(
        SCOPES_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? [];

    const header = req.headers.authorization ?? "";
    const token =
      typeof header === "string" && header.startsWith("Bearer ")
        ? header.slice("Bearer ".length).trim()
        : typeof header === "string"
          ? header.trim()
          : "";

    let record: AuthContext | null = null;

    if (token) {
      record = await this.resolveBearer(token);
    } else {
      record = await this.resolveSession(req, required);
    }

    if (!record) {
      throw new UnauthorizedException("Missing or invalid credentials");
    }

    if (required.length > 0 && !required.every((s) => record!.scopes.includes(s))) {
      throw new ForbiddenException("Insufficient API key scope");
    }

    req.auth = record;
    return true;
  }

  private async resolveBearer(token: string): Promise<AuthContext | null> {
    const fromDb = await this.platform.findApiKeyBySecret(token);
    if (fromDb) return fromDb;

    // Env keys are bootstrap fallback only when no DB keys exist.
    const dbKeyCount = await this.platform.countApiKeys();
    if (dbKeyCount > 0) return null;

    const envRecord = config.apiKeys.find((k) => k.key === token);
    return envRecord ?? null;
  }

  private async resolveSession(
    req: Request,
    required: Array<"ingest" | "query" | "verify">,
  ): Promise<AuthContext | null> {
    // Session auth is for console query/verify only — never ingest.
    if (required.includes("ingest")) return null;

    const cookie = readSessionCookie(req);
    if (!cookie) return null;
    const session = verifySession(cookie);
    if (!session) return null;

    const admin = await this.platform.findAdminById(session.sub);
    if (!admin) return null;

    const projectHeader = req.headers["x-project-id"];
    const projectId =
      typeof projectHeader === "string" ? projectHeader.trim() : "";
    if (!projectId) {
      throw new UnauthorizedException("X-Project-Id header required for session auth");
    }

    const project = await this.platform.findProject(projectId);
    if (!project) {
      throw new UnauthorizedException("Unknown project");
    }

    return {
      key: `session:${admin._id}`,
      tenantId: project._id,
      name: `admin:${admin.email}`,
      scopes: ["query", "verify"],
    };
  }
}
