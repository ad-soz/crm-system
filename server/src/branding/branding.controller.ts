import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { BrandingService } from './branding.service';
import { SetBrandingDto } from './dto/set-branding.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';

@Controller('branding')
export class BrandingController {
  constructor(private readonly branding: BrandingService) {}

  // Public, like the organisation theme: it is only the name and menu order shown in the page frame.
  @Get()
  get() {
    return this.branding.get();
  }

  @Put()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('appearance.manage')
  set(@Body() dto: SetBrandingDto) {
    return this.branding.update(dto);
  }
}