import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { StageRulesService } from './stage-rules.service';
import { SetStageRulesDto } from './dto/set-stage-rules.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';

// Responses are wrapped as { rules } so the shape can grow later.
@Controller('stage-rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('dealrules.manage')
export class StageRulesController {
  constructor(private readonly rules: StageRulesService) {}

  @Get()
  async get() {
    return { rules: await this.rules.get() };
  }

  @Put()
  async set(@Body() dto: SetStageRulesDto) {
    return { rules: await this.rules.set(dto.rules) };
  }
}
