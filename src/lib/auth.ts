// A static page can gate the controls, not grant filesystem or repository permissions.
const salt = 'umB182i7O8qGEdTAPcqO+EYRxzKCaRb+';
const verifier = 'OC5UMkkZ4eZQdlgGOapqzNkMo0lTqtgtsvsPMxL4kYE=';

export async function checkAdmin(user: string, password: string) {
  if (!globalThis.crypto?.subtle) throw new Error('Abre el sitio por HTTPS, en localhost o con doble clic para iniciar sesión.');
  const value = new TextEncoder().encode(`${user.trim()}\0${password}`);
  const key = await crypto.subtle.importKey('raw', value, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 600000,
    salt: Uint8Array.from(atob(salt), c => c.charCodeAt(0)),
  }, key, 256);
  return btoa(String.fromCharCode(...new Uint8Array(bits))) === verifier;
}