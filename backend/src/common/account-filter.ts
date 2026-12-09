export function isTestOrDemoAccount(user: {
  fullName?: string | null;
  email?: string | null;
}): boolean {
  const fullName = user.fullName?.toLowerCase() ?? "";
  const email = user.email?.toLowerCase() ?? "";
  return fullName.includes("test") || email.includes("test");
}
