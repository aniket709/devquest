
import { Queue } from 'bullmq';

async function main() {
  const queue = new Queue('challenge-evaluation', {
    connection: {
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT || 6379),
    },
  });

  const jobId = 'evaluation-cmxrh59zn000auix4tbakqdc2';

  try {
    const job = await queue.getJob(jobId);

    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    const state = await job.getState();

    console.log('Job ID:', job.id);
    console.log('Current state:', state);
    console.log('Attempt count:', job.attemptsMade);

    if (state !== 'failed') {
      throw new Error(`Expected failed state, received ${state}`);
    }

    await job.retry('failed');

    console.log('Job successfully moved back for retry.');
  } finally {
    await queue.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
