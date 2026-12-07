import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<{ date?: string; line?: string; trip?: string; result?: string; ticket?: string }>;
};

/**
 * The validation activity of 007 US3 (RF-12) is shown in the staff history (2026-12-07, at the product owner's
 * request): its validations tab has the attempts with their totals and filters, its tickets tab the look-up of one
 * ticket. This address stays, so old links land on the same records.
 */
export default async function StaffValidationsPage({ searchParams }: Props) {
  const { date, line, trip, result, ticket } = await searchParams;
  const query = new URLSearchParams();
  if (ticket?.trim()) {
    query.set("tab", "tickets");
    query.set("ticket", ticket.trim());
  } else {
    query.set("tab", "validations");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      query.set("from", date);
      query.set("to", date);
    }
    if (line?.trim()) query.set("line", line.trim());
    if (trip?.trim()) query.set("trip", trip.trim());
    if (result === "ACCEPTED" || result === "REFUSED") query.set("result", result);
  }
  redirect(`/staff/history?${query}`);
}
