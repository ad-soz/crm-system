import { Module } from '@nestjs/common';
import { HierarchiesController } from './hierarchies.controller';
import { HierarchiesService } from './hierarchies.service';

@Module({
  controllers: [HierarchiesController],
  providers: [HierarchiesService],
})
export class HierarchiesModule {}
