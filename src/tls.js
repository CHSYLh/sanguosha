/**
 * HTTPS 证书管理
 * - 优先使用用户放在 certs/server.key + certs/server.crt 的正式证书（如域名证书、mkcert 证书）
 * - 否则自动生成自签名证书并缓存到 certs/selfsigned.key / .crt
 *   自签名证书的 SAN 会包含 localhost、127.0.0.1 与当前所有局域网 IPv4，
 *   局域网设备首次访问时浏览器会提示「不安全」，点「继续访问」即可（无域名场景的通行做法）。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const selfsigned = require('selfsigned');
const { localIPs } = require('./net');

const CERT_DIR = path.join(__dirname, '..', 'certs');

function userCert() {
  const key = path.join(CERT_DIR, 'server.key');
  const crt = path.join(CERT_DIR, 'server.crt');
  if (fs.existsSync(key) && fs.existsSync(crt)) {
    return { key: fs.readFileSync(key), cert: fs.readFileSync(crt), selfSigned: false };
  }
  return null;
}

/** 缓存的自签名证书是否仍覆盖当前所有局域网 IP（IP 变化时重新生成） */
function cachedCertCovers(crtPem, ips) {
  try {
    const x = new crypto.X509Certificate(crtPem);
    const san = String(x.subjectAltName || '');
    if (!san.includes('localhost')) return false;
    return ips.every((ip) => san.includes(ip));
  } catch {
    return false;
  }
}

async function generate(ips) {
  const altNames = [
    { type: 2, value: 'localhost' },
    { type: 7, ip: '127.0.0.1' },
    ...ips.map((ip) => ({ type: 7, ip })),
  ];
  const pems = await selfsigned.generate(
    [{ name: 'commonName', value: 'sanguosha-lan' }],
    {
      notAfterDate: new Date(Date.now() + 3650 * 24 * 3600 * 1000),
      keySize: 2048,
      algorithm: 'sha256',
      extensions: [
        { name: 'basicConstraints', cA: false },
        { name: 'keyUsage', digitalSignature: true, keyEncipherment: true },
        { name: 'extKeyUsage', serverAuth: true },
        { name: 'subjectAltName', altNames },
      ],
    },
  );
  return { key: pems.private, cert: pems.cert };
}

/**
 * 取得 HTTPS 所需的 key/cert。
 * @returns {Promise<{key:Buffer|string, cert:Buffer|string, selfSigned:boolean}>}
 */
async function ensureCert() {
  const user = userCert();
  if (user) return user;

  if (!fs.existsSync(CERT_DIR)) fs.mkdirSync(CERT_DIR, { recursive: true });
  const keyPath = path.join(CERT_DIR, 'selfsigned.key');
  const crtPath = path.join(CERT_DIR, 'selfsigned.crt');
  const ips = localIPs().map((i) => i.address);

  if (fs.existsSync(keyPath) && fs.existsSync(crtPath)) {
    const cert = fs.readFileSync(crtPath);
    if (cachedCertCovers(cert, ips)) {
      return { key: fs.readFileSync(keyPath), cert, selfSigned: true };
    }
  }
  const { key, cert } = await generate(ips);
  fs.writeFileSync(keyPath, key);
  fs.writeFileSync(crtPath, cert);
  return { key, cert, selfSigned: true };
}

module.exports = { ensureCert, CERT_DIR };