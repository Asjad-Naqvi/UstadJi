import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
<<<<<<< HEAD
    // Hosted development databases can fail the initial cold connection.
    // Retry a bounded number of times; a persistent error still fails startup.
    for(let attempt=1;attempt<=3;attempt++) {
      try { await this.$connect(); return; }
      catch(error) {
        if(attempt===3)throw error;
        Logger.warn(`Database startup connection failed (${attempt}/3); retrying.`,PrismaService.name);
        await new Promise(resolve=>setTimeout(resolve,1000));
=======
    const maxAttempts = 3;
    const retryDelayMs = 2000;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (error) {
        if (attempt === maxAttempts) {
          this.logger.error(
            `Failed to connect to database after ${maxAttempts} attempts`,
            error instanceof Error ? error.stack : undefined
          );
          throw error;
        }
        this.logger.warn(
          `Database connection attempt ${attempt}/${maxAttempts} failed; retrying in ${retryDelayMs}ms...`
        );
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
>>>>>>> ayesha/workspace
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
