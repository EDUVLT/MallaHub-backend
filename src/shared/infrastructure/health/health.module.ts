import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { BackupHealthIndicator } from './backup.health.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController],
  providers: [BackupHealthIndicator],
})
export class HealthModule {}
