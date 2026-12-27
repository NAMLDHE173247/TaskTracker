import { notFound } from "next/navigation";
import { DailyDraftPanel } from "@/components/DailyDraftPanel";
import { isValidDateString } from "@/lib/domain/dates";

export default async function DraftPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!isValidDateString(date)) notFound();
  return <DailyDraftPanel key={date} date={date} />;
}
