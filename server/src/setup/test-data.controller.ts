import { Body, Controller, Get, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';
import { MAX_DAYS, MAX_KEEP, TestDataCleanupService } from './test-data-cleanup.service';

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

class DeleteRecentDto {
  @IsInt()
  @Min(1)
  @Max(MAX_DAYS)
  days!: number;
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

  /** How many records "Delete recent records" would remove. Changes nothing. */
  @Get('recent')
  previewRecent(@Query('days') days?: string) {
    return this.cleanup.previewRecent(days === undefined ? 7 : Number(days));
  }

  /** Delete every record created in the last `days` days, after making a backup. */
  @Post('delete-recent')
  deleteRecent(@Body() dto: DeleteRecentDto, @Request() req: any) {
    return this.cleanup.deleteRecent(dto.days, req.user.id);
  }
}
