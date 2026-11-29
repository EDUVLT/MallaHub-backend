import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import {
  DiskHealthIndicator,
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BackupHealthIndicator } from './backup.health.js';

/** Se avisa cuando el disco de los archivos subidos pasa del 90 % de uso. */
const DISK_MAX_USED = 0.9;

@ApiTags('health')
@AllowAnonymous()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaIndicator: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly disk: DiskHealthIndicator,
    private readonly backups: BackupHealthIndicator,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** El proceso está vivo. No depende de servicios externos. */
  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([]);
  }

  /** La API puede atender tráfico: la base de datos responde. */
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([this.database]);
  }

  /**
   * Estado de operación para el monitoreo externo (.github/workflows/monitor.yml): base de
   * datos, espacio en disco y antigüedad del último backup. Exige el header
   * X-Monitor-Token (MONITOR_TOKEN); sin él responde 404, como si no existiera.
   */
  @Get('ops')
  @HealthCheck()
  ops(@Headers('x-monitor-token') token?: string) {
    if (!this.isMonitor(token)) throw new NotFoundException();
    const backupsDir = this.config.get('BACKUPS_DIR', { infer: true });
    return this.health.check([
      this.database,
      () =>
        this.disk
          .checkStorage('disk', {
            path: this.config.get('STORAGE_ROOT', { infer: true }),
            thresholdPercent: DISK_MAX_USED,
          })
          .withTimeout(2000),
      ...(backupsDir ? [() => this.backups.check('backup', backupsDir)] : []),
    ]);
  }

  private isMonitor(token: string | undefined): boolean {
    const expected = this.config.get('MONITOR_TOKEN', { infer: true });
    if (!expected || !token) return false;
    const hash = (v: string) => createHash('sha256').update(v).digest();
    return timingSafeEqual(hash(token), hash(expected));
  }

  private readonly database = () =>
    this.prismaIndicator.pingCheck('database', this.prisma).withTimeout(1500);
}
