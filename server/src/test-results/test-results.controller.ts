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
import { TestResultsService } from './test-results.service';
import { CreateTestResultDto } from './dto/create-test-result.dto';
import { UpdateTestResultDto } from './dto/update-test-result.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('test-results')
@UseGuards(JwtAuthGuard)
export class TestResultsController {
  constructor(private readonly testResultsService: TestResultsService) {}

  @Post()
  create(@Body() dto: CreateTestResultDto, @Request() req: any) {
    return this.testResultsService.create(dto, req.user.id);
  }

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('releaseId') releaseId?: string,
    @Query('status') status?: string,
  ) {
    return this.testResultsService.findAll(
      page ? parseInt(page) : 1,
      limit ? parseInt(limit) : 100,
      { releaseId, status },
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.testResultsService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTestResultDto) {
    return this.testResultsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.testResultsService.remove(id);
  }
}
