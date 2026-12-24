const ONES = [
  "",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
  "eleventh",
  "twelfth",
  "thirteenth",
  "fourteenth",
  "fifteenth",
  "sixteenth",
  "seventeenth",
  "eighteenth",
  "nineteenth",
];
const TENS = ["", "", "twent", "thirt", "fort", "fift", "sixt", "sevent", "eight", "ninet"];

/**
 * A position in words: 1 gives "first" and 90 gives "ninetieth".
 * A number that is not from 1 to 99 comes back in figures, for example "101st".
 */
export function ordinalWord(position: number) {
  if (!Number.isInteger(position) || position < 1 || position > 99) {
    const two = Math.abs(position) % 100;
    const one = two % 10;
    const end =
      two > 10 && two < 14 ? "th" : one === 1 ? "st" : one === 2 ? "nd" : one === 3 ? "rd" : "th";
    return `${position}${end}`;
  }
  if (position < 20) {
    return ONES[position] ?? "";
  }
  const tens = TENS[Math.floor(position / 10)] ?? "";
  const ones = position % 10;
  return ones === 0 ? `${tens}ieth` : `${tens}y-${ONES[ones]}`;
}
