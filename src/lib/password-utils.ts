import crypto from 'crypto';
import { PASSWORD_POLICY, passwordSchema, validatePassword } from './password-policy';

export { PASSWORD_POLICY, passwordSchema, validatePassword };

/**
 * Genera una contraseña temporal segura (solo servidor / scripts)
 */
export function generateTemporaryPassword(): string {
  const chars = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    numbers: '0123456789',
    special: '!@#$%&*',
  };

  const getRandomChar = (str: string) => str[crypto.randomInt(0, str.length)];
  const allChars = chars.upper + chars.lower + chars.numbers + chars.special;

  const passArray = [
    getRandomChar(chars.upper),
    getRandomChar(chars.lower),
    getRandomChar(chars.numbers),
    getRandomChar(chars.special),
  ];

  for (let i = 4; i < 12; i++) {
    passArray.push(getRandomChar(allChars));
  }

  for (let i = passArray.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [passArray[i], passArray[j]] = [passArray[j], passArray[i]];
  }

  return passArray.join('');
}
