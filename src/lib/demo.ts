import "server-only";
import type { Role } from "./case";

const emails: Record<Role, string | undefined> = {
  landlord: process.env.DEMO_LANDLORD_EMAIL,
  tenant: process.env.DEMO_TENANT_EMAIL,
};

export const demoEnabled = Boolean(emails.landlord && emails.tenant && process.env.DEMO_PASSWORD);

export const demoCredentials = (role: Role) => ({
  email: emails[role]!,
  password: process.env.DEMO_PASSWORD!,
});

export const isDemoEmail = (email: string, role: Role) =>
  demoEnabled && email.toLowerCase() === emails[role]!.toLowerCase();
