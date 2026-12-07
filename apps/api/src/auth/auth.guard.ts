import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { config } from "../config";
import { SCOPES_KEY } from "./scopes.decorator";
import type { AuthContext } from "./auth.types";

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      auth?: AuthContext;
    }>();

    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ")
      ? header.slice("Bearer ".length).trim()
      : header.trim();

    if (!token) {
      throw new UnauthorizedException("Missing API key");
    }

    const record = config.apiKeys.find((k) => k.key === token);
    if (!record) {
      throw new UnauthorizedException("Invalid API key");
    }

    const required =
      this.reflector.getAllAndOverride<Array<"ingest" | "query" | "verify">>(
        SCOPES_KEY,
        [context.getHandler(), context.getClass()],
      ) ?? [];

    if (required.length > 0 && !required.every((s) => record.scopes.includes(s))) {
      throw new ForbiddenException("Insufficient API key scope");
    }

    req.auth = record;
    return true;
  }
}
