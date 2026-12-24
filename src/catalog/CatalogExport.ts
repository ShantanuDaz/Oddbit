import { ASSET_REGISTRY, type CatalogAssetDef } from './AssetRegistry';
import type { AssetMetrics, CatalogStage } from './CatalogStage';

interface CapturedAssetCard {
  def: CatalogAssetDef;
  metrics: AssetMetrics;
  stateLabel?: string;
  jpeg: Uint8Array;
  imgWidth: number;
  imgHeight: number;
}

function pdfEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function concatChunks(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Builds a minimal, standards-compliant PDF 1.4 document with embedded JPEG
 * screenshots and Helvetica metadata text (zero external dependencies).
 */
function buildPdfDocument(cards: CapturedAssetCard[], singleMode: boolean): Blob {
  const enc = new TextEncoder();
  const pageW = 842; // A4 Landscape pt
  const pageH = 595;
  const perPage = singleMode ? 1 : 4;
  const pageCount = Math.max(1, Math.ceil(cards.length / perPage));

  // Object ID layout:
  // 1: Catalog, 2: Pages, 3: Font(Helvetica), 4: Font(Helvetica-Bold)
  // Per page p: pageObjId, contentObjId
  // Per card c: imageObjId
  const objects: Array<{ id: number; body: Uint8Array }> = [];
  const pageObjIds: number[] = [];
  let nextId = 5;

  const imgObjIdByCard = new Map<number, number>();
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const id = nextId++;
    imgObjIdByCard.set(i, id);
    const header = enc.encode(
      `<< /Type /XObject /Subtype /Image /Width ${c.imgWidth} /Height ${c.imgHeight} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${c.jpeg.length} >>\nstream\n`
    );
    const footer = enc.encode('\nendstream');
    objects.push({ id, body: concatChunks([header, c.jpeg, footer]) });
  }

  for (let p = 0; p < pageCount; p++) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageObjIds.push(pageId);

    const start = p * perPage;
    const slice = cards.slice(start, start + perPage);
    const lines: string[] = [];

    // Header bar
    lines.push('0.078 0.090 0.110 rg 0 555 842 40 re f');
    lines.push('BT /F2 13 Tf 0.90 0.92 0.95 rg 28 570 Td (ODDBIT - 3D ASSET CATALOG SPEC) Tj ET');
    lines.push(
      `BT /F1 9 Tf 0.60 0.64 0.70 rg 720 570 Td (Page ${p + 1} / ${pageCount}) Tj ET`
    );

    const xObjectRefs: string[] = [];

    if (singleMode && slice.length === 1) {
      const c = slice[0];
      const imgName = `/Im0`;
      const imgId = imgObjIdByCard.get(start)!;
      xObjectRefs.push(`${imgName} ${imgId} 0 R`);

      const boxW = 786;
      const boxH = 380;
      const aspect = c.imgWidth / Math.max(1, c.imgHeight);
      let drawW = boxW;
      let drawH = drawW / aspect;
      if (drawH > boxH) {
        drawH = boxH;
        drawW = drawH * aspect;
      }
      const drawX = (pageW - drawW) * 0.5;
      const drawY = 155 + (boxH - drawH) * 0.5;

      lines.push(`q ${drawW.toFixed(1)} 0 0 ${drawH.toFixed(1)} ${drawX.toFixed(1)} ${drawY.toFixed(1)} cm ${imgName} Do Q`);

      // Spec footer block
      lines.push('0.95 0.96 0.97 rg 28 28 786 112 re f');
      lines.push('0.80 0.82 0.86 RG 1 w 28 28 786 112 re S');
      const stateSuffix = c.stateLabel ? ` (${c.stateLabel})` : '';
      lines.push(`BT /F2 14 Tf 0.10 0.12 0.16 rg 44 114 Td (${pdfEscape(c.def.name + stateSuffix)}) Tj ET`);
      lines.push(`BT /F1 10 Tf 0.32 0.36 0.42 rg 44 92 Td (Category: ${pdfEscape(c.def.category)}   |   Source: ${pdfEscape(c.def.sourceFile)}) Tj ET`);
      lines.push(
        `BT /F1 10 Tf 0.18 0.22 0.28 rg 44 70 Td (Dimensions: ${c.metrics.width} x ${c.metrics.height} x ${c.metrics.depth} units   |   Triangles: ${c.metrics.triangles.toLocaleString()}) Tj ET`
      );
      if (c.def.states && c.def.states.length > 0) {
        lines.push(
          `BT /F1 9 Tf 0.38 0.42 0.48 rg 44 48 Td (States: ${pdfEscape(c.def.states.join(', '))}) Tj ET`
        );
      }
    } else {
      const cols = 2;
      const cardW = 382;
      const cardH = 248;
      const gapX = 22;
      const gapY = 18;
      const originX = 28;
      const topY = 536;

      for (let idx = 0; idx < slice.length; idx++) {
        const c = slice[idx];
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = originX + col * (cardW + gapX);
        const cy = topY - (row + 1) * cardH - row * gapY;

        const imgName = `/Im${idx}`;
        const imgId = imgObjIdByCard.get(start + idx)!;
        xObjectRefs.push(`${imgName} ${imgId} 0 R`);

        // Card border
        lines.push(`0.96 0.97 0.98 rg ${cx} ${cy} ${cardW} ${cardH} re f`);
        lines.push(`0.82 0.84 0.88 RG 0.8 w ${cx} ${cy} ${cardW} ${cardH} re S`);

        // Image area inside top of card
        const maxImgW = cardW - 16;
        const maxImgH = 166;
        const aspect = c.imgWidth / Math.max(1, c.imgHeight);
        let drawW = maxImgW;
        let drawH = drawW / aspect;
        if (drawH > maxImgH) {
          drawH = maxImgH;
          drawW = drawH * aspect;
        }
        const ix = cx + (cardW - drawW) * 0.5;
        const iy = cy + 72 + (maxImgH - drawH) * 0.5;
        lines.push(`q ${drawW.toFixed(1)} 0 0 ${drawH.toFixed(1)} ${ix.toFixed(1)} ${iy.toFixed(1)} cm ${imgName} Do Q`);

        // Text metadata
        lines.push(`BT /F2 11 Tf 0.10 0.12 0.16 rg ${cx + 12} ${cy + 52} Td (${pdfEscape(c.def.name)}) Tj ET`);
        lines.push(
          `BT /F1 8.5 Tf 0.35 0.40 0.46 rg ${cx + 12} ${cy + 36} Td (${pdfEscape(c.def.category)}  |  ${c.metrics.width} x ${c.metrics.height} x ${c.metrics.depth}  |  ${c.metrics.triangles.toLocaleString()} tris) Tj ET`
        );
        lines.push(
          `BT /F1 8 Tf 0.45 0.50 0.56 rg ${cx + 12} ${cy + 20} Td (${pdfEscape(c.def.sourceFile)}) Tj ET`
        );
      }
    }

    const streamStr = lines.join('\n');
    const streamBytes = enc.encode(streamStr);
    const contentBody = concatChunks([
      enc.encode(`<< /Length ${streamBytes.length} >>\nstream\n`),
      streamBytes,
      enc.encode('\nendstream'),
    ]);
    objects.push({ id: contentId, body: contentBody });

    const pageDict =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xObjectRefs.join(' ')} >> >> ` +
      `/Contents ${contentId} 0 R >>`;
    objects.push({ id: pageId, body: enc.encode(pageDict) });
  }

  const rootObjects: Array<{ id: number; body: Uint8Array }> = [
    { id: 1, body: enc.encode('<< /Type /Catalog /Pages 2 0 R >>') },
    {
      id: 2,
      body: enc.encode(
        `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`
      ),
    },
    { id: 3, body: enc.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>') },
    { id: 4, body: enc.encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>') },
    ...objects,
  ].sort((a, b) => a.id - b.id);

  const chunks: Uint8Array[] = [enc.encode('%PDF-1.4\n')];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (const obj of rootObjects) {
    offsets[obj.id] = cursor;
    const head = enc.encode(`${obj.id} 0 obj\n`);
    const tail = enc.encode('\nendobj\n');
    chunks.push(head, obj.body, tail);
    cursor += head.length + obj.body.length + tail.length;
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref`, `0 ${rootObjects.length + 1}`, `0000000000 65535 f `];
  for (let id = 1; id <= rootObjects.length; id++) {
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n `);
  }
  const trailer =
    `trailer\n<< /Size ${rootObjects.length + 1} /Root 1 0 R >>\n` +
    `startxref\n${xrefOffset}\n%%EOF`;
  chunks.push(enc.encode(xrefLines.join('\n') + '\n' + trailer));

  return new Blob([concatChunks(chunks)], { type: 'application/pdf' });
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function exportSingleAssetPdf(
  stage: CatalogStage,
  def: CatalogAssetDef,
  stateLabel?: string
): Promise<void> {
  const metrics = await stage.loadAsset(def.id, stateLabel);
  await nextAnimationFrame();
  const canvas = stage.getCanvas();
  const jpeg = stage.captureJpegBytes(0.92);
  const blob = buildPdfDocument(
    [
      {
        def,
        metrics,
        stateLabel,
        jpeg,
        imgWidth: canvas.width,
        imgHeight: canvas.height,
      },
    ],
    true
  );
  downloadBlob(blob, `${def.id}.pdf`);
}

export async function exportAllAssetsPdf(
  stage: CatalogStage,
  restoreId: string,
  restoreState: string | undefined,
  onProgress?: (current: number, total: number, name: string) => void
): Promise<void> {
  const cards: CapturedAssetCard[] = [];
  const canvas = stage.getCanvas();

  for (let i = 0; i < ASSET_REGISTRY.length; i++) {
    const def = ASSET_REGISTRY[i];
    onProgress?.(i + 1, ASSET_REGISTRY.length, def.name);
    const metrics = await stage.loadAsset(def.id, def.defaultState);
    await nextAnimationFrame();
    const jpeg = stage.captureJpegBytes(0.88);
    cards.push({
      def,
      metrics,
      jpeg,
      imgWidth: canvas.width,
      imgHeight: canvas.height,
    });
  }

  await stage.loadAsset(restoreId, restoreState);
  const blob = buildPdfDocument(cards, false);
  downloadBlob(blob, 'oddbit-asset-catalog.pdf');
}

interface VideoOverlayState {
  title: string;
  subtitle: string;
  indexLabel?: string;
}

function drawVideoOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlay: VideoOverlayState
): void {
  const padX = 18;
  const boxH = 54;
  const margin = 20;
  const y = height - boxH - margin;

  ctx.save();
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  const titleW = ctx.measureText(overlay.title).width;
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const subW = ctx.measureText(overlay.subtitle).width;
  const indexW = overlay.indexLabel ? ctx.measureText(overlay.indexLabel).width + 18 : 0;
  const boxW = Math.min(width - margin * 2, Math.max(titleW + indexW, subW) + padX * 2 + 6);

  ctx.fillStyle = 'rgba(20, 23, 28, 0.90)';
  ctx.fillRect(margin, y, boxW, boxH);

  ctx.strokeStyle = '#262b34';
  ctx.lineWidth = 1;
  ctx.strokeRect(margin, y, boxW, boxH);

  // Left accent bar
  ctx.fillStyle = '#e09f5a';
  ctx.fillRect(margin, y, 3, boxH);

  ctx.fillStyle = '#f3f6fa';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, Inter, sans-serif';
  ctx.fillText(overlay.title, margin + padX, y + 23);

  if (overlay.indexLabel) {
    ctx.fillStyle = '#e09f5a';
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(overlay.indexLabel, margin + boxW - indexW + 4, y + 22);
  }

  ctx.fillStyle = '#9aa4b2';
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(overlay.subtitle, margin + padX, y + 42);
  ctx.restore();
}

export async function recordCatalogVideo(
  stage: CatalogStage,
  mode: 'single' | 'all',
  currentId: string,
  currentState: string | undefined,
  restoreSpin: boolean,
  onProgress?: (label: string) => void
): Promise<void> {
  const webglCanvas = stage.getCanvas();
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('In-browser video recording is not supported by this browser.');
  }

  const composite = document.createElement('canvas');
  composite.width = webglCanvas.width;
  composite.height = webglCanvas.height;
  const ctx = composite.getContext('2d');
  if (!ctx || typeof composite.captureStream !== 'function') {
    throw new Error('In-browser video recording is not supported by this browser.');
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = composite.captureStream(30);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_500_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const currentDef = stage.getCurrentAssetDef() ?? ASSET_REGISTRY[0];
  const overlay: VideoOverlayState = {
    title: currentDef.name,
    subtitle: currentDef.category,
  };

  let recording = true;
  const drawLoop = () => {
    if (!recording) return;
    ctx.drawImage(webglCanvas, 0, 0, composite.width, composite.height);
    drawVideoOverlay(ctx, composite.width, composite.height, overlay);
    requestAnimationFrame(drawLoop);
  };

  stage.setTurntableSpin(true);
  recorder.start(100);
  requestAnimationFrame(drawLoop);

  if (mode === 'single') {
    const metrics = await stage.loadAsset(currentId, currentState);
    await nextAnimationFrame();
    overlay.title = currentState ? `${currentDef.name} (${currentState})` : currentDef.name;
    overlay.subtitle = `${currentDef.category}  |  ${metrics.width} x ${metrics.height} x ${metrics.depth}  |  ${metrics.triangles.toLocaleString()} tris`;
    onProgress?.('Recording 360° spin...');
    await waitMs(3200);
  } else {
    for (let i = 0; i < ASSET_REGISTRY.length; i++) {
      const def = ASSET_REGISTRY[i];
      onProgress?.(`Recording ${i + 1}/${ASSET_REGISTRY.length}: ${def.name}`);
      const metrics = await stage.loadAsset(def.id, def.defaultState);
      await nextAnimationFrame();
      overlay.title = def.name;
      overlay.indexLabel = `${i + 1}/${ASSET_REGISTRY.length}`;
      overlay.subtitle = `${def.category}  |  ${metrics.width} x ${metrics.height} x ${metrics.depth}  |  ${metrics.triangles.toLocaleString()} tris`;
      await waitMs(850);
    }
    await stage.loadAsset(currentId, currentState);
  }

  recording = false;
  recorder.stop();
  const blob = await donePromise;
  stage.setTurntableSpin(restoreSpin);

  const filename = mode === 'single' ? `${currentId}.webm` : 'oddbit-asset-catalog.webm';
  downloadBlob(blob, filename);
}
