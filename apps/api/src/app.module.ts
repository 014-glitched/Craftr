import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { GraphQLModule } from "@nestjs/graphql";
import { ApolloDriver, ApolloDriverConfig } from "@nestjs/apollo";
import { join } from "path";
import type { Request, Response } from "express";
import { AuthModule } from "./modules/auth/auth.module";
import { AuthService } from "./modules/auth/auth.service";
import { HealthModule } from "./modules/health/health.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import { WorkspacesModule } from "./modules/workspaces/workspaces.module";
import { TeamsModule } from "./modules/teams/teams.module";
import { ProjectsModule } from "./modules/projects/projects.module";
import { AuditModule } from "./modules/audit/audit.module";
import { PrismaModule } from "./common/prisma/prisma.module";
import { TenancyModule } from "./common/tenancy/tenancy.module";
import type { AuthUser } from "./modules/auth/auth.types";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../../.env"],
    }),
    PrismaModule,
    TenancyModule,
    AuditModule,
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [AuthModule],
      inject: [AuthService],
      useFactory: (authService: AuthService) => ({
        autoSchemaFile: join(process.cwd(), "src/schema.gql"),
        sortSchema: true,
        playground: true,
        subscriptions: {
          "graphql-ws": {
            onConnect: async (ctx) => {
              const headers = new Headers();
              const cookie = ctx.connectionParams?.cookie;
              if (typeof cookie === "string" && cookie.length > 0) {
                headers.set("cookie", cookie);
              }
              const session = await authService.getSessionFromHeaders(headers);
              if (!session?.user) {
                throw new Error("Authentication required");
              }
              const extra = ctx.extra as { user?: AuthUser };
              extra.user = session.user as AuthUser;
            },
          },
        },
        context: ({
          req,
          res,
          extra,
        }: {
          req?: Request;
          res?: Response;
          extra?: { user?: AuthUser };
        }) => ({
          req,
          res,
          user: extra?.user,
        }),
        formatError: (formattedError) => ({
          message: formattedError.message,
          path: formattedError.path,
          extensions: {
            code: formattedError.extensions?.code,
          },
        }),
      }),
    }),
    AuthModule,
    HealthModule,
    OrganizationsModule,
    WorkspacesModule,
    TeamsModule,
    ProjectsModule,
  ],
})
export class AppModule {}
