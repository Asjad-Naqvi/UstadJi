import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  async onModuleInit() {
    // Hosted development databases can fail the initial cold connection.
    // Retry a bounded number of times; a persistent error still fails startup.
    for(let attempt=1;attempt<=3;attempt++) {
      try { await this.$connect(); return; }
      catch(error) {
        if(attempt===3)throw error;
        Logger.warn(`Database startup connection failed (${attempt}/3); retrying.`,PrismaService.name);
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
