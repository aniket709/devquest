import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import cors from "cors";




async function bootstrap() {
  const app = await NestFactory.create(AppModule);


/*  cors issue */

  app.enableCors({
    origin: 'http://localhost:5174',
    credentials: true,
  });

  /*  global middleware */
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  /* swagger api */
  
  const config = new DocumentBuilder()
  .setTitle('DevQuest API')
  .setDescription('API documentation for the DevQuest platform')
  .setVersion('1.0')
  .addBearerAuth()
  .build();

const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup('api/docs', app, document);
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
