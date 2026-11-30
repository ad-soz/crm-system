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
import { ProgrammesService } from './programmes.service';
import { CreateProgrammeDto } from './dto/create-programme.dto';
import { UpdateProgrammeDto } from './dto/update-programme.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('programmes')
@UseGuards(JwtAuthGuard)
export class ProgrammesController {
  constructor(private readonly programmesService: ProgrammesService) {}

  @Post()
  create(@Body() dto: CreateProgrammeDto, @Request() req: any) {
    return this.programmesService.create(dto, req.user.id);
  }

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
  ) {
    return this.programmesService.findAll(
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 100,
      { status },
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.programmesService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateProgrammeDto) {
    return this.programmesService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.programmesService.remove(id);
  }
}
