import { randomInt } from 'node:crypto';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/l/I)

/** A random code for a short link (56^6 ≈ 3·10^10 possibilities, so codes can't be guessed). */
export function newCode(length = 6): string {
  let s = '';
  for (let i = 0; i < length; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export const CODE_PATTERN = /^[a-zA-Z0-9]{4,16}$/;
