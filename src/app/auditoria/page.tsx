import type { Metadata } from "next";
import { AuditWorkspace } from "@/components/audit/audit-workspace";

export const metadata: Metadata = {
  title: "Auditoria & Oracle",
};

export default function AuditoriaPage() {
  return <AuditWorkspace />;
}
