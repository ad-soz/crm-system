import { Module } from '@nestjs/common';
import { SeedDataController } from './seed-data.controller';
import { TestDataController } from './test-data.controller';
import { TestDataCleanupService } from './test-data-cleanup.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [SeedDataController, TestDataController],
  providers: [TestDataCleanupService],
})
export class SetupModule {}
