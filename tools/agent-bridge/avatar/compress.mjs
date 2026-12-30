// Step 2 of 2: node compress.mjs <raw.glb> <avatar.glb>  (packages: see README.md)
import { statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [src, out] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const doc = await io.read(src);
await doc.transform(
  dedup(), prune(), weld(),
  // Positions and morphs stay float: three.js r134 reads morph targets raw, so normalized integers break the face
  quantize({ pattern: /^(NORMAL|TEXCOORD|JOINTS|WEIGHTS)(_\d+)?$/, patternTargets: /^$/ }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 })
);

// Float mantissas full of noise don't compress; 1/50 mm is far below what is visible
const snap = (accessor) => {
  const a = accessor.getArray();
  if (!(a instanceof Float32Array)) return;
  for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 32768) / 32768;
  accessor.setArray(a);
};
for (const mesh of doc.getRoot().listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    snap(prim.getAttribute('POSITION'));
    for (const target of prim.listTargets()) snap(target.getAttribute('POSITION'));
  }
}

doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(out, doc);
for (const t of doc.getRoot().listTextures()) console.log(t.getMimeType(), t.getSize(), `${Math.round(t.getImage().length / 1024)} KB`);
console.log(`${(statSync(src).size / 1048576).toFixed(2)} MB -> ${(statSync(out).size / 1048576).toFixed(2)} MB`);
