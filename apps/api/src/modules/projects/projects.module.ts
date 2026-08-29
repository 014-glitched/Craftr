import { Module } from "@nestjs/common";
import { WorkspacesModule } from "../workspaces/workspaces.module";
import { ProjectsPubSubService } from "./projects-pubsub.service";
import { ProjectsResolver } from "./projects.resolver";
import { ProjectsService } from "./projects.service";

@Module({
  imports: [WorkspacesModule],
  providers: [ProjectsService, ProjectsResolver, ProjectsPubSubService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
