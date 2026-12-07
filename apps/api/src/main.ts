import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:3000"],
  });
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
  console.log(`Audit API listening on http://localhost:${port}`);
}

bootstrap();
