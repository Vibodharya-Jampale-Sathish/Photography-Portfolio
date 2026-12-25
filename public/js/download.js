// Saves a copy of a photograph with the photographer's name written into the pixels.
export async function downloadMarked(src, owner, title) {
  const bitmap = await createImageBitmap(await (await fetch(src)).blob());
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  const text = `© ${owner}`;
  const short = Math.min(canvas.width, canvas.height);
  let size = Math.round(short * 0.04);
  const font = () => `italic ${size}px "EB Garamond", Georgia, serif`;
  await document.fonts.load(font(), text);
  ctx.font = font();
  // Long names shrink to fit narrow pictures.
  const widest = canvas.width * 0.8;
  if (ctx.measureText(text).width > widest) {
    size = Math.floor(size * widest / ctx.measureText(text).width);
    ctx.font = font();
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.shadowColor = 'rgb(0 0 0 / 0.65)';
  ctx.shadowBlur = size * 0.35;
  ctx.fillText(text, canvas.width - short * 0.035, canvas.height - short * 0.04);

  const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
  if (!blob) throw new Error('Could not prepare the download.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${(title || 'photograph').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'photograph'}.jpg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
