/**
 * 武将头像资源构建：把生成的 hero-*.jpg 原图压缩为 512×512 WebP，
 * 输出到 public/img/heroes/{武将id}.webp，供前端按武将 id 懒加载。
 * 原图转换后移入临时目录备份（不删除）。
 * 用法：node tools/build-portraits.js
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { HEROES } = require('../src/heroes');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'public', 'img', 'heroes');
const BACKUP = path.join(process.env.TEMP || require('os').tmpdir(), 'qwenwork', 'sgs-portrait-src');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(BACKUP, { recursive: true });
  const ids = new Set(HEROES.map((h) => h.id));
  const files = fs.readdirSync(ROOT).filter((f) => /^hero-.+\.jpg$/i.test(f));
  let ok = 0;
  const missing = [];
  for (const id of ids) {
    let src = path.join(ROOT, `hero-${id}.jpg`);
    if (!fs.existsSync(src)) src = path.join(BACKUP, `hero-${id}.jpg`);
    if (!fs.existsSync(src)) { missing.push(id); continue; }
    const dest = path.join(OUT, `${id}.webp`);
    // 平台会在图片底部叠加「AI生成」水印（约底部40px内），裁掉底部100px去除
    const meta = await sharp(src).metadata();
    const cropH = Math.max(1, meta.height - 100);
    await sharp(src)
      .extract({ left: 0, top: 0, width: meta.width, height: cropH })
      .resize(512, 512, { fit: 'cover' })
      .webp({ quality: 82 })
      .toFile(dest);
    if (path.dirname(src) === ROOT) fs.renameSync(src, path.join(BACKUP, `hero-${id}.jpg`));
    ok++;
  }
  console.log(`已生成 ${ok} 张 WebP 头像 -> public/img/heroes/`);
  if (missing.length) console.log('缺少原图的武将：' + missing.join('、'));
  const total = fs.readdirSync(OUT).reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0);
  console.log(`头像总体积 ${(total / 1024 / 1024).toFixed(2)} MB`);
})();