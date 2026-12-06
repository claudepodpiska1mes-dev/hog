export function hasPerm(profile, perm) {
  return profile.role === 'superadmin' || Boolean(profile.admin_permissions?.includes(perm));
}
