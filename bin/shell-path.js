/*
 * A path inside a command that Kreft prints for the user to copy, such as `cd my-app`.
 *
 * A folder name with a space ("My Apps/shop") would be split in two by the shell, so `cd My Apps/shop` fails. Such a path
 * is printed in quotes. Double quotes work in bash, zsh, PowerShell and cmd; a path with a character that bash and zsh read
 * inside double quotes ($, `, \, ! or ") gets single quotes instead, except on Windows, where `\` separates the folders.
 */

const PLAIN = /^[\w@%+=:,./\\-]+$/;
const SPECIAL_IN_DOUBLE_QUOTES = /["$`\\!]/;

function shellPath(p, platform = process.platform) {
  const text = String(p);
  if (PLAIN.test(text)) return text;
  if (platform !== 'win32' && SPECIAL_IN_DOUBLE_QUOTES.test(text)) return `'${text.replace(/'/g, `'\\''`)}'`;
  return `"${text}"`;
}

module.exports = { shellPath };
