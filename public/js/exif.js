// Reads only the camera maker and model from a JPEG. Nothing else (no location, no date) is looked at.
export async function cameraName(file) {
  try {
    const view = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (view.getUint16(0) !== 0xffd8) return '';
    for (let at = 2; at + 10 < view.byteLength; at += 2 + view.getUint16(at + 2)) {
      if (view.getUint16(at) !== 0xffe1 || view.getUint32(at + 4) !== 0x45786966) continue; // "Exif"
      const tiff = at + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const short = (o) => view.getUint16(o, little);
      const long = (o) => view.getUint32(o, little);
      const dir = tiff + long(tiff + 4);
      const found = {};
      for (let i = 0; i < short(dir); i++) {
        const entry = dir + 2 + i * 12;
        const tag = short(entry);
        if (tag !== 0x010f && tag !== 0x0110) continue;
        const length = long(entry + 4);
        const start = length > 4 ? tiff + long(entry + 8) : entry + 8;
        const bytes = new Uint8Array(view.buffer, start, length);
        found[tag] = new TextDecoder().decode(bytes).replace(/\0.*$/s, '').trim();
      }
      const make = found[0x010f] || '';
      const model = found[0x0110] || '';
      const brand = make.split(/\s+/)[0];
      return (model.toLowerCase().startsWith(brand.toLowerCase()) ? model : `${brand} ${model}`).trim();
    }
  } catch {
    // A damaged or unusual file just has no camera name.
  }
  return '';
}
