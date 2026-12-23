import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';
import { MAX_KEEP, TestDataCleanupService } from './test-data-cleanup.service';

class SetKeepDto {
  @IsInt()
  @Min(0)
  @Max(MAX_KEEP)
  keep!: number;
}

class CleanupDto {
  /** Keep about this many of each kind this time; leave out to use the saved setting. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_KEEP)
  keep?: number;
}

/** Settings > Test data: the cleanup setting, and the cleanup itself. Manage users only. */
@Controller('setup/test-data')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('users.manage')
export class TestDataController {
  constructor(private readonly cleanup: TestDataCleanupService) {}

  @Get()
  status() {
    return this.cleanup.status();
  }

  @Put('keep')
  async setKeep(@Body() dto: SetKeepDto) {
    return { keep: await this.cleanup.setKeep(dto.keep) };
  }

  @Post('cleanup')
  run(@Body() dto: CleanupDto) {
    return this.cleanup.cleanup(dto.keep);
  }
}
