const { readFileSync, promises: fs } = require('node:fs');
const { parseEnv } = require('node:util');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const sharp = require('sharp');
const { CloudinaryService } = require('../dist/media/cloudinary.service');
const source = process.argv[2];
if (source) {
  const values = parseEnv(readFileSync(source, 'utf8'));
  for (const key of ['CLOUDINARY_CLOUD_NAME','CLOUDINARY_API_KEY','CLOUDINARY_API_SECRET'])
    if (values[key]) process.env[key] = values[key];
}
process.env.MEDIA_STORAGE = 'cloudinary';
(async () => {
  const directory = await fs.mkdtemp(join(tmpdir(), 'halo-storage-check-'));
  const file = join(directory, 'release-check.png');
  const service = new CloudinaryService();
  let asset;
  try {
    const ping = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/ping`, {
      headers: { authorization: `Basic ${Buffer.from(`${process.env.CLOUDINARY_API_KEY}:${process.env.CLOUDINARY_API_SECRET}`).toString("base64")}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!ping.ok) throw new Error(`Cloudinary credential check failed (${ping.status}); replace the configured key/secret pair`);
    console.log("PASS Cloudinary credential check");
    await sharp({ create: { width: 128, height: 128, channels: 3, background: '#20352d' } }).png().toFile(file);
    asset = await service.upload(file, 'image/png', 'halo-release-check.png');
    console.log('PASS authenticated synthetic-image upload');
    const signed = service.signedUrl(asset.publicId, asset.format);
    const image = await fetch(signed, { signal: AbortSignal.timeout(15000) });
    if (!image.ok) throw new Error(`Private signed image delivery failed (${image.status})`);
    console.log('PASS signed private image delivery');
    const unsigned = signed.replace(/\/s--[^/]+--\//, '/');
    const denied = await fetch(unsigned, { signal: AbortSignal.timeout(15000) });
    if (denied.ok) throw new Error('Unsigned private image delivery was unexpectedly allowed');
    console.log('PASS unsigned private image access denied');
  } finally {
    if (asset) { await service.destroy(asset.publicId); console.log('PASS synthetic-image permanent deletion'); }
    await fs.unlink(file).catch(() => undefined);
  }
})().catch(error => { console.error(`FAIL ${error.message}`); process.exitCode = 1; });
