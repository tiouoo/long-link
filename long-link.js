import { crc32 } from 'node:zlib';

const utf8 = new TextDecoder('utf-8', { fatal: true });
const checksumSize = 4;
const maxPathLength = 60 * 1024;
const invalidLink = '长链接无法解析';

function isSymbol(value) {
  return typeof value === 'string' && [...value].length === 1 && !/[\p{Cc}\p{Cs}]/u.test(value);
}

function isAlphabet(zero, one) {
  return isSymbol(zero) && isSymbol(one) && zero !== one;
}

function destinationFor(value) {
  if (typeof value !== 'string' || !value || /[\p{Cc}]/u.test(value)) {
    throw new Error('请输入有效的目标链接');
  }

  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(value);
  const hasHostPort = /^(?:localhost|[^:/?#]+\.[^:/?#]*):\d+(?:[/?#]|$)/iu.test(value);
  let absolute = `https://${value}`;
  if (value.startsWith('//')) {
    absolute = `https:${value}`;
  } else if (hasScheme && !hasHostPort) {
    absolute = value;
  } else if (/^[/\\?#]/u.test(value)) {
    throw new Error('请输入有效的目标链接');
  }

  const url = URL.parse(absolute);
  if (!url || ['javascript:', 'data:', 'vbscript:'].includes(url.protocol)) {
    throw new Error('请输入有效的目标链接');
  }
  return url.href;
}

export function encodeLink(value, zero, one, pathLimit = maxPathLength) {
  if (!isAlphabet(zero, one)) {
    throw new Error('请为 0 和 1 各输入一个不同的字符');
  }

  const original = typeof value === 'string' ? value.trim() : value;
  destinationFor(original);
  const target = Buffer.from(original, 'utf8');
  const checksum = Buffer.alloc(checksumSize);
  checksum.writeUInt32BE(crc32(target));

  const symbols = [zero, one].map((symbol) => {
    return /[^\p{ASCII}\p{White_Space}\p{C}]/u.test(symbol) ? symbol : encodeURIComponent(symbol);
  });
  const bytes = Buffer.concat([target, checksum]);
  const path = symbols.join('') + Array.from(bytes, (byte) => {
    return byte.toString(2).padStart(8, '0').replace(/[01]/g, (bit) => symbols[bit]);
  }).join('');

  const encodedLength = path.replace(/[^\p{ASCII}]/gu, encodeURIComponent).length;
  if (encodedLength > pathLimit) {
    throw new Error('生成的长链接太长，请缩短目标链接');
  }
  return path;
}

export function decodeLink(path) {
  const [zero, one, ...bits] = decodeURIComponent(path);
  if (!isAlphabet(zero, one) || bits.length % 8 || bits.length <= checksumSize * 8) {
    throw new Error(invalidLink);
  }

  const bytes = Buffer.alloc(bits.length / 8);
  for (let index = 0; index < bits.length; index += 1) {
    const symbol = bits[index];
    if (symbol !== zero && symbol !== one) throw new Error(invalidLink);
    const byteIndex = Math.floor(index / 8);
    bytes[byteIndex] = (bytes[byteIndex] << 1) | Number(symbol === one);
  }

  const checksumOffset = bytes.length - checksumSize;
  const target = bytes.subarray(0, checksumOffset);
  if (crc32(target) !== bytes.readUInt32BE(checksumOffset)) throw new Error(invalidLink);
  return destinationFor(utf8.decode(target));
}
