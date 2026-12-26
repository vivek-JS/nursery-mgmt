import {
  isRamAgriInputAdmin,
  isRamAgriMaster,
  isSuperAdminUser,
  normalizeJob,
} from "workspace/agriAccess";

function rolesUpper(user) {
  return [user?.jobTitle, user?.role].map((r) => normalizeJob({ jobTitle: r }));
}

/** Match backend canApproveRamAgriParty + Ram Agri admin jobs. */
export function canApproveRamAgriParty(user) {
  if (!user) return false;
  if (isSuperAdminUser(user) || isRamAgriMaster(user) || isRamAgriInputAdmin(user)) return true;
  return rolesUpper(user).some((r) => ["ADMIN", "SUPER_ADMIN", "SUPERADMIN"].includes(r));
}

export function canOpeningStockDryRun(user) {
  if (!user) return false;
  if (isSuperAdminUser(user) || isRamAgriMaster(user) || isRamAgriInputAdmin(user)) return true;
  return rolesUpper(user).some((r) => ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "ACCOUNTANT"].includes(r));
}