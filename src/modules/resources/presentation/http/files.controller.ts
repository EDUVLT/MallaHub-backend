import { Controller, Get, Put, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  receiveSignedUpload,
  StorageDisk,
  serveSignedUrl,
} from '@nestjs/storage';
import type { Request, Response } from 'express';
import { Public } from '../../../identity/index.js';

/**
 * Enlaces firmados de archivos. El navegador llega aquí directo (FILES_PUBLIC_URL), sin
 * pasar por el frontend: la firma, que vence en minutos, es la autorización. La emite la
 * API solo después de comprobar permisos (ResourcesController).
 */
@ApiExcludeController()
@Public()
@Controller('files')
export class FilesController {
  constructor(private readonly disk: StorageDisk) {}

  @Put()
  async upload(@Req() req: Request, @Res() res: Response) {
    await receiveSignedUpload(this.disk, { req, res });
    res.status(204).end();
  }

  @Get()
  download(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // La vista previa vive en el dominio del frontend: <img> y PDF.js leen el archivo desde
    // otro origen. La firma (que vence en minutos) sigue siendo la autorización.
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Accept-Ranges, Content-Range, Content-Length',
    );
    return serveSignedUrl(this.disk, {
      req,
      res,
      cacheControl: 'private, no-store',
    });
  }
}
