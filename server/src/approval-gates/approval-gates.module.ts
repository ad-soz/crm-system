import { Module } from '@nestjs/common';
import { ApprovalGatesController } from './approval-gates.controller';
import { ApprovalGatesService } from './approval-gates.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [ApprovalGatesController],
  providers: [ApprovalGatesService],
  exports: [ApprovalGatesService],
})
export class ApprovalGatesModule {}
