import {
  ApolloClient,
  HttpLink,
  InMemoryCache,
  split,
  type ApolloLink,
} from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions";
import { Kind, OperationTypeNode } from "graphql";
import { createClient } from "graphql-ws";

const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

function isSubscriptionOperation(op: ApolloLink.Operation) {
  return op.query.definitions.some(
    (def) =>
      def.kind === Kind.OPERATION_DEFINITION &&
      def.operation === OperationTypeNode.SUBSCRIPTION,
  );
}

function makeWsLink() {
  const wsUrl = `${apiUrl.replace(/^http/, "ws")}/graphql`;
  return new GraphQLWsLink(
    createClient({
      url: wsUrl,
      connectionParams: () => {
        if (typeof document === "undefined") return {};
        return { cookie: document.cookie };
      },
      retryAttempts: 5,
      shouldRetry: () => true,
    }),
  );
}

export function makeApolloClient() {
  const httpLink = new HttpLink({
    uri: `${apiUrl}/graphql`,
    credentials: "include",
  });

  const link =
    typeof window === "undefined"
      ? httpLink
      : split(isSubscriptionOperation, makeWsLink(), httpLink);

  return new ApolloClient({
    link,
    cache: new InMemoryCache(),
  });
}

let client: ApolloClient | null = null;

export function getApolloClient() {
  if (!client) {
    client = makeApolloClient();
  }
  return client;
}
