import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';
import { HierarchiesService } from './hierarchies.service';
import { AddMemberDto, CreateHierarchyDto, MoveMemberDto, UpdateHierarchyDto } from './dto/hierarchy.dto';

@Controller('hierarchies')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class HierarchiesController {
  constructor(private readonly hierarchies: HierarchiesService) {}

  @Get()
  @RequirePermissions('hierarchies.view')
  list(@Query('typeId') typeId?: string, @Query('subtypeId') subtypeId?: string, @Query('includeRetired') includeRetired?: string) {
    return this.hierarchies.list({ typeId, subtypeId, includeRetired: includeRetired !== 'false' });
  }

  @Get(':id')
  @RequirePermissions('hierarchies.view')
  findOne(@Param('id') id: string) {
    return this.hierarchies.findOne(id);
  }

  @Post()
  @RequirePermissions('hierarchies.manage')
  create(@Body() dto: CreateHierarchyDto) {
    return this.hierarchies.create(dto);
  }

  @Patch(':id')
  @RequirePermissions('hierarchies.manage')
  update(@Param('id') id: string, @Body() dto: UpdateHierarchyDto) {
    return this.hierarchies.update(id, dto);
  }

  @Post(':id/members')
  @RequirePermissions('hierarchies.manage')
  addMember(@Param('id') id: string, @Body() dto: AddMemberDto) {
    return this.hierarchies.addMember(id, dto);
  }

  @Patch(':id/members/:memberId')
  @RequirePermissions('hierarchies.manage')
  moveMember(@Param('id') id: string, @Param('memberId') memberId: string, @Body() dto: MoveMemberDto) {
    return this.hierarchies.moveMember(id, memberId, dto.parentId);
  }

  @Delete(':id/members/:memberId')
  @RequirePermissions('hierarchies.manage')
  removeMember(@Param('id') id: string, @Param('memberId') memberId: string) {
    return this.hierarchies.removeMember(id, memberId);
  }
}
