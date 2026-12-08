import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OBJECT_STORAGE } from './object-storage.js';
import { R2ObjectStorage } from './r2-object-storage.js';
import { StorageService } from './storage.service.js';

/**
 * Files live on Cloudflare R2 in every environment: local dev uses its own dev
 * bucket (docs/storage.md). Nothing outside this module names the provider, so
 * swapping it is a class here, behind the `ObjectStorage` interface.
 */
@Module({
  providers: [
    StorageService,
    {
      provide: OBJECT_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new R2ObjectStorage(config),
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
