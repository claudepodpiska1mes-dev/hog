import { supabase } from './supabase.js';

/** Тонкая обёртка над Edge Function admin-users (единственное место с service_role). */
async function callAdminUsers(action, body) {
  const { data, error } = await supabase.functions.invoke('admin-users', {
    body: { action, ...body },
  });
  if (error) throw error;
  if (data?.error) throw new Error(data.error);
  return data;
}

export const createUser = (user) => callAdminUsers('create_user', { user });
export const createUsersBatch = (users) => callAdminUsers('create_batch', { users });
export const createAdmin = (user) => callAdminUsers('create_admin', { user });
export const resetPassword = (userId, newPassword) =>
  callAdminUsers('reset_password', { user_id: userId, new_password: newPassword });
export const blockUser = (userId) => callAdminUsers('block', { user_id: userId });
export const unblockUser = (userId) => callAdminUsers('unblock', { user_id: userId });
