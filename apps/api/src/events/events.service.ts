import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import {
  AuditValidationError,
  normalizeAuditEvent,
  type AuditEvent,
  type AuditEventInput,
} from "@auditsdk/schema";
import type { EventStreamPublisher } from "@auditsdk/streaming";
import { STREAM_PUBLISHER } from "../streaming/streaming.module";
import type { AuthContext } from "../auth/auth.types";

@Injectable()
export class EventsService {
  constructor(
    @Inject(STREAM_PUBLISHER)
    private readonly publisher: EventStreamPublisher,
  ) {}

  async ingest(
    auth: AuthContext,
    body: { events?: AuditEventInput[]; event?: AuditEventInput },
  ): Promise<{ accepted: number; ids: string[] }> {
    const inputs = body.events ?? (body.event ? [body.event] : []);
    if (inputs.length === 0) {
      throw new BadRequestException("No events provided");
    }
    if (inputs.length > 100) {
      throw new BadRequestException("Batch size exceeds 100");
    }

    const normalized: AuditEvent[] = [];

    for (const input of inputs) {
      let event: AuditEvent;
      try {
        event = normalizeAuditEvent(input);
      } catch (err) {
        if (err instanceof AuditValidationError) {
          throw new BadRequestException({
            message: err.message,
            issues: err.issues,
          });
        }
        throw err;
      }

      if (event.data.tenant_id !== auth.tenantId) {
        throw new ForbiddenException(
          "tenant_id does not match authenticated tenant",
        );
      }

      // Never trust client-supplied integrity.
      delete event.data.integrity;
      normalized.push(event);
    }

    const ids = await this.publisher.publishBatch(normalized);
    return { accepted: normalized.length, ids };
  }
}
