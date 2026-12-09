import { Module } from "@nestjs/common";
import { SetupController } from "./setup.controller";
import { AuthController } from "./auth.controller";
import { ProjectsController } from "./projects.controller";
import { SessionGuard } from "./session.guard";

@Module({
  controllers: [SetupController, AuthController, ProjectsController],
  providers: [SessionGuard],
  exports: [SessionGuard],
})
export class AdminModule {}
