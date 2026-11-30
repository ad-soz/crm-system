import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ApprovalGatesService } from './approval-gates.service';
import { CreateApprovalGateDto } from './dto/create-approval-gate.dto';
import { UpdateApprovalGateDto } from './dto/update-approval-gate.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('approval-gates')
@UseGuards(JwtAuthGuard)
export class ApprovalGatesController {
  constructor(private readonly approvalGatesService: ApprovalGatesService) {}

  @Post()
  create(@Body() dto: CreateApprovalGateDto, @Request() req: any) {
    return this.approvalGatesService.create(dto, req.user.id);
  }

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('releaseId') releaseId?: string,
    @Query('status') status?: string,
  ) {
    return this.approvalGatesService.findAll(
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 100,
      { releaseId, status },
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.approvalGatesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateApprovalGateDto, @Request() req: any) {
    return this.approvalGatesService.update(id, dto, req.user.id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.approvalGatesService.remove(id);
  }
}
