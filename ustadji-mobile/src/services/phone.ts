export function normalizePakistanPhone(phone: string): string {
  const compact = phone.trim().replace(/[\s\-().]/g, "");

  if (compact.startsWith("0092")) return `+92${compact.slice(4)}`;
  if (compact.startsWith("+92")) return compact;
  if (compact.startsWith("92")) return `+${compact}`;
  if (compact.startsWith("0")) return `+92${compact.slice(1)}`;
  if (compact.startsWith("3")) return `+92${compact}`;

  return compact;
}
