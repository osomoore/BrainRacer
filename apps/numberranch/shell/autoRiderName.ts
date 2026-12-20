/** Next distinct, profile-name-safe default for a newly created Number Ranch rider. */
export function nextAutoRiderName(existing: readonly string[]): string {
  const names = new Set(existing);
  for (let index = 0; ; index++) {
    let n = index + 1;
    let suffix = '';
    while (n > 0) {
      n--;
      suffix = String.fromCharCode(65 + (n % 26)) + suffix;
      n = Math.floor(n / 26);
    }
    const name = `Rider ${suffix}`;
    if (!names.has(name)) return name;
  }
}
