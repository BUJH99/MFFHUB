export const localAdminPath = '/local-admin';

export function canOpenLocalAdmin() {
  return process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
    && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
}

export function isLocalAdmin() {
  return canOpenLocalAdmin() && [localAdminPath, `${localAdminPath}/`].includes(window.location.pathname);
}
