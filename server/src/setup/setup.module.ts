import { Module } from '@nestjs/common';
import { SeedDataController } from './seed-data.controller';
import { TestDataController } from './test-data.controller';
import { TestDataCleanupService } from './test-data-cleanup.service';
import { PrismaModule } from '../prisma/prisma.module';
import { BackupsModule } from '../backups/backups.module';

@Module({
  imports: [PrismaModule, BackupsModule],
  controllers: [SeedDataController, TestDataController],
  providers: [TestDataCleanupService],
})
export class SetupModule {}
