import { randomUUID } from 'node:crypto';
import { Global, Module } from '@nestjs/common';
import { Clock } from '../../application/ports/clock.js';
import { IdGenerator } from '../../domain/id-generator.js';

class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

class UuidGenerator extends IdGenerator {
  next(): string {
    return randomUUID();
  }
}

/** Adaptadores de los puertos transversales Clock e IdGenerator. */
@Global()
@Module({
  providers: [
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: UuidGenerator },
  ],
  exports: [Clock, IdGenerator],
})
export class CoreModule {}
