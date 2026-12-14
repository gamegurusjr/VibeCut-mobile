/* VibeCut - project files (.vibecut): project + all media + used fonts in one file */
const ProjectFile = (() => {
  const P = {};
  const MAGIC = [0x56, 0x49, 0x42, 0x45, 0x43, 0x55, 0x54, 0x02]; // "VIBECUT" + format version 2

  /* Layout: MAGIC(8) | headerLength u32le | header JSON (utf8) | media + font bytes ...
     Media offsets in the header are relative to the start of the data section. */
  P.build = async ({ media = true } = {}) => {
    const parts = [], metas = [], fonts = []; let off = 0;
    for (const m of Object.values(S.media)) {
      const meta = { id: m.id, name: m.name, kind: m.kind, dur: m.dur, w: m.w, h: m.h, thumbs: m.thumbs || [], noAudio: m.noAudio, generated: m.generated };
      if (media && m.blob) { meta.offset = off; meta.length = m.blob.size; meta.mime = m.blob.type || ''; parts.push(m.blob); off += m.blob.size; }
      metas.push(meta);
    }
    if (media) {
      const used = new Set(S.project.clips.filter(c => c.type === 'text').map(c => c.text.font));
      for (const name of used) {
        if (!Fonts.custom.includes(name)) continue;
        const rec = await DB.get('fonts', name); if (!rec || !rec.buf) continue;
        const b = new Blob([rec.buf]); fonts.push({ name, offset: off, length: b.size }); parts.push(b); off += b.size;
      }
    }
    const header = { format: 'vibecut', version: 2, app: 'VibeCut', saved: new Date().toISOString(), hasMedia: media, project: S.project, media: metas, fonts };
    const hb = new TextEncoder().encode(JSON.stringify(header));
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, hb.length, true);
    return new Blob([new Uint8Array(MAGIC), len, hb, ...parts], { type: 'application/x-vibecut' });
  };

  P.parse = async (file) => {
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isBundle = MAGIC.slice(0, 7).every((b, i) => head[i] === b);
    if (!isBundle) { // legacy JSON project (no media)
      const d = JSON.parse(await file.text()); if (!d.project) throw new Error('Not a VibeCut project');
      return { header: { project: d.project, media: d.media || [], fonts: [] }, blobFor: () => null };
    }
    const hl = new DataView(head.buffer).getUint32(8, true);
    if (hl <= 0 || 12 + hl > file.size) throw new Error('Project file is damaged');
    const header = JSON.parse(new TextDecoder().decode(await file.slice(12, 12 + hl).arrayBuffer()));
    if (!header.project) throw new Error('Project file is damaged');
    const base = 12 + hl;
    return { header, blobFor: (e) => (e && e.length != null) ? file.slice(base + e.offset, base + e.offset + e.length, e.mime || '') : null, base };
  };
  return P;
})();
