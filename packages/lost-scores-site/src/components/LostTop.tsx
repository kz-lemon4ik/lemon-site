import ScoreTable from "@/components/ScoreTable";
import { Message } from "@/components/States";
import type { PotentialRow } from "@/lib/api";
import { useSection } from "@/lib/i18n";

export function LostTop({ rows }: { rows: PotentialRow[] }) {
  const t = useSection("profile");
  return rows.length > 0 ? <ScoreTable rows={rows} kind="potential" /> : <Message title={t("noTopTitle")}>{t("noTop")}</Message>;
}
