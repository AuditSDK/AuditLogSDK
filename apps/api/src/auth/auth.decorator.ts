import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AuthContext } from "./auth.types";

export const Auth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const req = ctx.switchToHttp().getRequest<{ auth: AuthContext }>();
    return req.auth;
  },
);
