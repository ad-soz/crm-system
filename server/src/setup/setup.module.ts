import { Module } from '@nestjs/common';
import { SeedDataController } from './seed-data.controller';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [SeedDataController],
})
export class SetupModule {}
