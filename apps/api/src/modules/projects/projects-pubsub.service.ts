import { Injectable } from "@nestjs/common";
import { PubSub } from "graphql-subscriptions";
import type { TaskModel } from "./projects.types";

export type TaskUpdatedEvent = {
  taskUpdated: TaskModel & { projectId: string };
};

@Injectable()
export class ProjectsPubSubService {
  private readonly pubSub = new PubSub();

  async publishTaskUpdated(task: TaskModel & { projectId: string }) {
    await this.pubSub.publish("taskUpdated", { taskUpdated: task });
  }

  taskUpdatedIterator() {
    return this.pubSub.asyncIterableIterator<TaskUpdatedEvent>("taskUpdated");
  }
}
