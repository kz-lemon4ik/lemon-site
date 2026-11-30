import SourceTicks from "@/components/SourceTicks";
import { LOST_STATUSES, type LostStatus } from "@/lib/api";
import { useFormat } from "@/lib/format";
import { useSection } from "@/lib/i18n";

export default function StatusTicks({
  counts,
  on,
  toggle,
}: {
  counts: Record<LostStatus, number> | undefined;
  on: ReadonlySet<LostStatus>;
  toggle: (status: LostStatus) => void;
}) {
  const t = useSection("profile");
  const f = useFormat();
  const present = LOST_STATUSES.filter((status) => (counts?.[status] ?? 0) > 0);
  if (!counts || present.length < 2) {
    return null;
  }
  return (
    <div className="pt-4">
      <SourceTicks
        label={t("statuses")}
        options={present.map((id) => ({ id, label: `${t(`tool.source.${id}`)} · ${f.whole(counts[id])}` }))}
        on={on}
        toggle={toggle}
      />
    </div>
  );
}
