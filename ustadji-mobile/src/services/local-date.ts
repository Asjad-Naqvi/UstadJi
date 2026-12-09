export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isMoreThanTenMinutesBeforeAppointment(
  date: string,
  time: string,
  now: Date = new Date()
): boolean {
  const appointmentDate = date.slice(0, 10);
  const start = new Date(`${appointmentDate}T${time}:00+05:00`);
  return Number.isFinite(start.getTime()) && start.getTime() - now.getTime() > 10 * 60 * 1000;
}
