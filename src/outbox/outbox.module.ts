
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { OutboxRelayService } from './outbox-relay.service';

@Module({
  imports: [
    BullModule.registerQueue(
      {
        name: 'challenge-execution',
      },
      {
        name: 'challenge-evaluation',
      },
    ),
  ],
  providers: [OutboxRelayService],
})
export class OutboxModule {}
