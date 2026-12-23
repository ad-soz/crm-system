import { Body, Controller, Get, Post, Query, Request, UseGuards } from '@nestjs/common';
import { IsInt, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';
import { MAX_DAYS, TestDataCleanupService } from './test-data-cleanup.service';

class DeleteRecentDto {
  @IsInt()
  @Min(1)
  @Max(MAX_DAYS)
  days!: number;
}

/** Settings > Test data: delete recent records. Manage users only. */
@Controller('setup/test-data')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('users.manage')
export class TestDataController {
  constructor(private readonly cleanup: TestDataCleanupService) {}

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
