/** A random token identifying this browser to the server, and the player's chosen name. Kept in localStorage. */
export function sessionId() {
  let id = localStorage.getItem('groundhog.session');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('groundhog.session', id);
  }
  return id;
}

export function playerName() {
  return localStorage.getItem('groundhog.name') ?? '';
}

export function setPlayerName(name: string) {
  localStorage.setItem('groundhog.name', name);
}
