import { Module } from '@nestjs/common';
import { DockerSandboxAdapter } from './docker-sandbox.adapter';

@Module({
  providers: [DockerSandboxAdapter],
  exports: [DockerSandboxAdapter],
})
export class DockerSandboxModule {}