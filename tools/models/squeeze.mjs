// Packs the shapes inside assets/models and assets/people with meshopt. Nothing is rounded and no picture is touched: every
// triangle comes back exactly as it was, which this checks before it writes a file. js/assets.js unpacks them.
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//   node tools/models/squeeze.mjs assets/models/new-chair.glb ...
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// every triangle of every part as text, starting from a fixed corner so that only the order may differ, plus pictures, bones and placement
const print = doc => {
  const r = doc.getRoot(), bytes = a => a && Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  return JSON.stringify([
    r.listMeshes().map(m => m.listPrimitives().map(p => {
      const at = p.listSemantics().sort().map(s => p.getAttribute(s)), ix = p.getIndices().getArray(), one = i => at.map(a => a.getElement(i, []).join()).join('|'), T = [];
      for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [one(ix[i]), one(ix[i + 1]), one(ix[i + 2])]; T.push([[a, b, c], [b, c, a], [c, a, b]].map(t => t.join('/')).sort()[0]); }
      return [p.listSemantics().sort(), p.getMaterial()?.getName(), T.sort()];
    })),
    r.listTextures().map(t => bytes(t.getImage())), r.listNodes().map(n => [n.getName(), n.getMatrix()]), r.listSkins().map(s => [s.listJoints().map(j => j.getName()), bytes(s.getInverseBindMatrices()?.getArray())]),
  ]);
};
for (const f of process.argv.slice(2)) {
  const size = fs.statSync(f).size, doc = await io.read(f), before = print(doc);
  await doc.transform(reorder({ encoder: MeshoptEncoder })); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = await io.writeBinary(doc); if (print(await io.readBinary(out)) !== before) throw new Error(`${f} would change; left as it was`);
  if (out.length < size) fs.writeFileSync(f, out); console.log(f, size, '->', Math.min(size, out.length));
}
