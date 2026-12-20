// 32 symbols, no 0/O or 1/I. Odd weights catch any single-symbol substitution.
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
function check(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++)
    sum += (2 * i + 1) * alphabet.indexOf(body[i]);
  return alphabet[sum % 32];
}
export function trackingNumber() {
  const body = Array.from(
    crypto.getRandomValues(new Uint8Array(10)),
    (n) => alphabet[n % 32],
  ).join("");
  return "PIQ" + body + check(body);
}
export function validTracking(code) {
  return (
    /^PQ-[0-9A-F]{24}$/.test(code) ||
    (/^PIQ[2-9A-HJ-NP-Z]{11}$/.test(code) &&
      check(code.slice(3, 13)) === code[13])
  );
}
