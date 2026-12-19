import { panic } from "better-result";
import { createContext, use } from "react";
import type { OwnerData } from "@/lib/use-owner-data";

export type Dashboard = { readonly owner: string; readonly data: OwnerData };

export const DashboardContext = createContext<Dashboard | undefined>(undefined);

export function useDashboard(): Dashboard {
  return use(DashboardContext) ?? panic("useDashboard runs only inside the dashboard layout");
}
