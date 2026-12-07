import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AuditQuerySchema, type AuditQuery } from "@auditlog/schema";
import type { AuditStorage } from "@auditlog/storage";
import { AUDIT_STORAGE } from "../storage/storage.module";
import type { AuthContext } from "../auth/auth.types";

@Injectable()
export class QueryService {
  constructor(
    @Inject(AUDIT_STORAGE) private readonly storage: AuditStorage,
  ) {}

  async search(auth: AuthContext, raw: Record<string, unknown>) {
    const parsed = AuditQuerySchema.parse({
      ...raw,
      tenant_id: auth.tenantId,
    });

    if (raw.tenant_id && raw.tenant_id !== auth.tenantId) {
      throw new ForbiddenException("Cannot query another tenant");
    }

    return this.storage.find(parsed as AuditQuery);
  }

  async getById(auth: AuthContext, id: string) {
    const event = await this.storage.getById(auth.tenantId, id);
    if (!event) throw new NotFoundException("Event not found");
    return event;
  }

  async verify(
    auth: AuthContext,
    options: { fromSequence?: number; limit?: number } = {},
  ) {
    return this.storage.verifyChain(auth.tenantId, options);
  }

  async facets(auth: AuthContext) {
    return this.storage.getFacets(auth.tenantId);
  }
}
