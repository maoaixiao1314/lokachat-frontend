import { createContext, useContext } from "react";
import type { twinClient } from "../api/twin";

type TwinSession = {
  client: ReturnType<typeof twinClient>;
  subject: string | null;
  getToken?: () => Promise<string | null>;
  logout?: () => Promise<void>;
};

const Session = createContext<TwinSession | null>(null);
export const TwinSessionProvider = Session.Provider;

export function useTwinSession() {
  const session = useContext(Session);
  if (!session) throw new Error("Twin session is required");
  return session;
}
