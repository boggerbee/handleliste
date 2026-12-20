// Husker en invitasjonskode fra en lenke som ble åpnet før brukeren var logget inn,
// slik at den kan brukes rett etter innlogging.

let pendingCode: string | null = null;

export function setPendingJoinCode(code: string) {
  pendingCode = code;
}

export function takePendingJoinCode(): string | null {
  const code = pendingCode;
  pendingCode = null;
  return code;
}
