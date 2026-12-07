import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import type { AuditEventInput } from "@auditlog/schema";
import { ApiKeyGuard } from "../auth/auth.guard";
import { Auth } from "../auth/auth.decorator";
import { Scopes } from "../auth/scopes.decorator";
import type { AuthContext } from "../auth/auth.types";
import { EventsService } from "./events.service";

@Controller("v1/events")
@UseGuards(ApiKeyGuard)
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @Scopes("ingest")
  ingest(
    @Auth() auth: AuthContext,
    @Body()
    body: { events?: AuditEventInput[]; event?: AuditEventInput },
  ) {
    return this.events.ingest(auth, body);
  }
}
