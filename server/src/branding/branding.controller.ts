import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { BrandingService } from './branding.service';
import { SetOrgNameDto } from './dto/set-org-name.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';

@Controller('branding')
export class BrandingController {
  constructor(private readonly branding: BrandingService) {}

  // Public, like the organisation theme: it is only the name shown in the page header.
  @Get()
  async get() {
    return { name: await this.branding.getName() };
  }

  @Put()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('appearance.manage')
  async set(@Body() dto: SetOrgNameDto) {
    return { name: await this.branding.setName(dto.name) };
  }
}