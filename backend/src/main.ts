import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function bootstrap() {
  // rawBody est indispensable pour vérifier la signature HMAC du webhook Chargily.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.enableCors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000' });
  await app.listen(Number(process.env.PORT || 3001));
}
bootstrap();
