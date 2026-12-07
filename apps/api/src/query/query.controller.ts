import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiKeyGuard } from "../auth/auth.guard";
import { Auth } from "../auth/auth.decorator";
import { Scopes } from "../auth/scopes.decorator";
import type { AuthContext } from "../auth/auth.types";
import { QueryService } from "./query.service";

@Controller("v1")
@UseGuards(ApiKeyGuard)
export class QueryController {
  constructor(private readonly query: QueryService) {}

  @Get("events")
  @Scopes("query")
  search(
    @Auth() auth: AuthContext,
    @Query() query: Record<string, string>,
  ) {
    return this.query.search(auth, query);
  }

  @Get("meta/facets")
  @Scopes("query")
  facets(@Auth() auth: AuthContext) {
    return this.query.facets(auth);
  }

  @Get("events/:id")
  @Scopes("query")
  getOne(@Auth() auth: AuthContext, @Param("id") id: string) {
    return this.query.getById(auth, id);
  }

  @Get("integrity/verify")
  @Scopes("verify")
  verify(
    @Auth() auth: AuthContext,
    @Query("fromSequence") fromSequence?: string,
    @Query("limit") limit?: string,
  ) {
    return this.query.verify(auth, {
      fromSequence: fromSequence ? Number(fromSequence) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }
}
