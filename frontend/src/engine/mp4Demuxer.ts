/**
 * Bayan Studio V9.0.0 — Pure-TypeScript ISO-BMFF (MP4/M4V/MOV) Demuxer for Streaming WebCodecs
 *
 * Eliminates the catastrophic HTMLVideoElement.currentTime per-frame seek bottleneck
 * (24 random-access keyframe-rewind seeks/sec -> sequential 1-pass VideoDecoder streaming)
 * AND enables zero-transcode AAC audio packet passthrough straight into mp4-muxer
 * (0 MB Float32 PCM decode spike, 0 ms audio re-encoding).
 */

export interface DemuxedSample {
  offset: number;
  size: number;
  dtsUs: number;
  ptsUs: number;
  durationUs: number;
  isKeyframe: boolean;
}

export interface DemuxedVideoTrack {
  trackId: number;
  codec: string;
  width: number;
  height: number;
  rotationDeg: number;
  timescale: number;
  durationSec: number;
  fps: number;
  description: Uint8Array;
  samples: DemuxedSample[];
}

export interface DemuxedAudioTrack {
  trackId: number;
  codec: string;
  sampleRate: number;
  numberOfChannels: number;
  timescale: number;
  durationSec: number;
  description: Uint8Array | null;
  samples: DemuxedSample[];
}

export interface DemuxedMp4 {
  durationSec: number;
  video: DemuxedVideoTrack | null;
  audio: DemuxedAudioTrack | null;
}

interface Box {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

function readFourCC(bytes: Uint8Array, pos: number): string {
  return String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
}

function iterBoxes(bytes: Uint8Array, view: DataView, start: number, end: number): Box[] {
  const boxes: Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos, false);
    const type = readFourCC(bytes, pos + 4);
    let headerSize = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      const hi = view.getUint32(pos + 8, false);
      const lo = view.getUint32(pos + 12, false);
      size = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < headerSize || pos + size > end) break;
    boxes.push({ type, start: pos, dataStart: pos + headerSize, end: pos + size });
    pos += size;
  }
  return boxes;
}

function findBox(boxes: Box[], type: string): Box | undefined {
  return boxes.find((b) => b.type === type);
}

function toHex2(n: number): string {
  return n.toString(16).padStart(2, "0").toUpperCase();
}

function parseAvcCodecString(avcC: Uint8Array): string {
  if (avcC.byteLength >= 4) {
    return `avc1.${toHex2(avcC[1])}${toHex2(avcC[2])}${toHex2(avcC[3])}`;
  }
  return "avc1.640028";
}

function parseHevcCodecString(hvcC: Uint8Array): string {
  if (hvcC.byteLength >= 13) {
    const profileSpace = (hvcC[1] >> 6) & 0x03;
    const tierFlag = (hvcC[1] >> 5) & 0x01;
    const profileIdc = hvcC[1] & 0x1f;
    const levelIdc = hvcC[12];
    const spaceStr = ["", "A", "B", "C"][profileSpace] || "";
    const tierStr = tierFlag ? "H" : "L";
    return `hvc1.${spaceStr}${profileIdc}.4.${tierStr}${levelIdc}.B0`;
  }
  return "hvc1.1.6.L93.B0";
}

/**
 * Extracts raw AudioSpecificConfig bytes from an MP4 `esds` fullbox so WebCodecs/mp4-muxer
 * can remux AAC packets directly without decoding/re-encoding audio.
 */
function extractEsdsAudioSpecificConfig(bytes: Uint8Array, start: number, end: number): Uint8Array | null {
  let pos = start + 4; // skip version + flags
  const readVarLen = (): number => {
    let val = 0;
    for (let i = 0; i < 4 && pos < end; i++) {
      const b = bytes[pos++];
      val = (val << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
    return val;
  };
  while (pos < end) {
    const tag = bytes[pos++];
    const len = readVarLen();
    if (pos + len > end) break;
    if (tag === 0x03) {
      // ES_Descriptor: skip ES_ID (2) + flags (1) + optional fields
      if (pos + 3 > end) break;
      const flags = bytes[pos + 2];
      pos += 3;
      if (flags & 0x80) pos += 2;
      if (flags & 0x40) pos += 1 + (bytes[pos] || 0);
      if (flags & 0x20) pos += 2;
    } else if (tag === 0x04) {
      // DecoderConfigDescriptor: objectTypeIndication(1) + streamType(1) + bufferSize(3) + maxBitrate(4) + avgBitrate(4) = 13 bytes
      pos += 13;
    } else if (tag === 0x05) {
      // DecoderSpecificInfo = AudioSpecificConfig
      return bytes.slice(pos, pos + len);
    } else {
      pos += len;
    }
  }
  return null;
}

const AAC_SAMPLE_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

function parseAudioSpecificConfigInfo(asc: Uint8Array | null): { sampleRate: number; channels: number } | null {
  if (!asc || asc.byteLength < 2) return null;
  const freqIdx = ((asc[0] & 0x07) << 1) | ((asc[1] & 0x80) >> 7);
  const chanCfg = (asc[1] >> 3) & 0x0f;
  const sr = freqIdx < AAC_SAMPLE_RATES.length ? AAC_SAMPLE_RATES[freqIdx] : 48000;
  const ch = chanCfg > 0 && chanCfg <= 6 ? chanCfg : 2;
  return { sampleRate: sr, channels: ch };
}

function parseRotationFromMatrix(view: DataView, matrixPos: number): number {
  // 3x3 fixed-point matrix: a, b, u, c, d, v, x, y, w (16.16 fixed point for a,b,c,d)
  const a = view.getInt32(matrixPos, false) / 65536;
  const b = view.getInt32(matrixPos + 4, false) / 65536;
  const deg = Math.round((Math.atan2(b, a) * 180) / Math.PI);
  const norm = ((deg % 360) + 360) % 360;
  if (norm === 90 || norm === 180 || norm === 270) return norm;
  return 0;
}

/**
 * Demuxes an ISO-BMFF MP4 byte buffer into sequential WebCodecs video & raw AAC audio sample tables.
 * Returns null cleanly if the buffer is not a supported MP4 container (so caller falls back safely).
 */
export function demuxMp4Buffer(buffer: ArrayBuffer): DemuxedMp4 | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 32) return null;
  const view = new DataView(buffer);

  const topBoxes = iterBoxes(bytes, view, 0, bytes.byteLength);
  const ftyp = findBox(topBoxes, "ftyp");
  const moov = findBox(topBoxes, "moov");
  if (!ftyp || !moov) return null;

  const moovChildren = iterBoxes(bytes, view, moov.dataStart, moov.end);
  let movieDurationSec = 0;
  const mvhd = findBox(moovChildren, "mvhd");
  if (mvhd && mvhd.dataStart + 20 <= mvhd.end) {
    const version = bytes[mvhd.dataStart];
    if (version === 1 && mvhd.dataStart + 32 <= mvhd.end) {
      const ts = view.getUint32(mvhd.dataStart + 20, false);
      const durHi = view.getUint32(mvhd.dataStart + 24, false);
      const durLo = view.getUint32(mvhd.dataStart + 28, false);
      if (ts > 0) movieDurationSec = (durHi * 4294967296 + durLo) / ts;
    } else if (version === 0 && mvhd.dataStart + 20 <= mvhd.end) {
      const ts = view.getUint32(mvhd.dataStart + 12, false);
      const dur = view.getUint32(mvhd.dataStart + 16, false);
      if (ts > 0) movieDurationSec = dur / ts;
    }
  }

  let videoTrack: DemuxedVideoTrack | null = null;
  let audioTrack: DemuxedAudioTrack | null = null;

  for (const trak of moovChildren) {
    if (trak.type !== "trak") continue;
    const trakBoxes = iterBoxes(bytes, view, trak.dataStart, trak.end);
    const tkhd = findBox(trakBoxes, "tkhd");
    const mdia = findBox(trakBoxes, "mdia");
    if (!mdia) continue;

    let trackId = 0;
    let rotationDeg = 0;
    if (tkhd) {
      const ver = bytes[tkhd.dataStart];
      if (ver === 1 && tkhd.dataStart + 76 <= tkhd.end) {
        trackId = view.getUint32(tkhd.dataStart + 20, false);
        rotationDeg = parseRotationFromMatrix(view, tkhd.dataStart + 52);
      } else if (ver === 0 && tkhd.dataStart + 64 <= tkhd.end) {
        trackId = view.getUint32(tkhd.dataStart + 12, false);
        rotationDeg = parseRotationFromMatrix(view, tkhd.dataStart + 40);
      }
    }

    const mdiaBoxes = iterBoxes(bytes, view, mdia.dataStart, mdia.end);
    const mdhd = findBox(mdiaBoxes, "mdhd");
    const hdlr = findBox(mdiaBoxes, "hdlr");
    const minf = findBox(mdiaBoxes, "minf");
    if (!mdhd || !hdlr || !minf) continue;

    if (hdlr.dataStart + 12 > hdlr.end) continue;
    const handlerType = readFourCC(bytes, hdlr.dataStart + 8);
    if (handlerType !== "vide" && handlerType !== "soun") continue;

    const mdVer = bytes[mdhd.dataStart];
    let timescale = 0;
    let mdDur = 0;
    if (mdVer === 1 && mdhd.dataStart + 32 <= mdhd.end) {
      timescale = view.getUint32(mdhd.dataStart + 20, false);
      mdDur = view.getUint32(mdhd.dataStart + 24, false) * 4294967296 + view.getUint32(mdhd.dataStart + 28, false);
    } else if (mdVer === 0 && mdhd.dataStart + 20 <= mdhd.end) {
      timescale = view.getUint32(mdhd.dataStart + 12, false);
      mdDur = view.getUint32(mdhd.dataStart + 16, false);
    }
    if (!timescale) continue;
    const trackDurSec = mdDur / timescale;

    const minfBoxes = iterBoxes(bytes, view, minf.dataStart, minf.end);
    const stbl = findBox(minfBoxes, "stbl");
    if (!stbl) continue;
    const stblBoxes = iterBoxes(bytes, view, stbl.dataStart, stbl.end);

    const stsd = findBox(stblBoxes, "stsd");
    const stts = findBox(stblBoxes, "stts");
    const ctts = findBox(stblBoxes, "ctts");
    const stsc = findBox(stblBoxes, "stsc");
    const stsz = findBox(stblBoxes, "stsz");
    const stco = findBox(stblBoxes, "stco");
    const co64 = findBox(stblBoxes, "co64");
    const stss = findBox(stblBoxes, "stss");
    if (!stsd || !stts || !stsc || !stsz || (!stco && !co64)) continue;

    // 1. Sample sizes (stsz)
    if (stsz.dataStart + 12 > stsz.end) continue;
    const uniformSize = view.getUint32(stsz.dataStart + 4, false);
    const sampleCount = view.getUint32(stsz.dataStart + 8, false);
    if (sampleCount === 0 || sampleCount > 5_000_000) continue;
    const sampleSizes = new Uint32Array(sampleCount);
    if (uniformSize > 0) {
      sampleSizes.fill(uniformSize);
    } else {
      if (stsz.dataStart + 12 + sampleCount * 4 > stsz.end) continue;
      for (let i = 0; i < sampleCount; i++) {
        sampleSizes[i] = view.getUint32(stsz.dataStart + 12 + i * 4, false);
      }
    }

    // 2. Chunk offsets (stco / co64)
    const chunkOffsets: number[] = [];
    if (stco && stco.dataStart + 8 <= stco.end) {
      const cnt = view.getUint32(stco.dataStart + 4, false);
      for (let i = 0; i < cnt && stco.dataStart + 8 + i * 4 + 4 <= stco.end; i++) {
        chunkOffsets.push(view.getUint32(stco.dataStart + 8 + i * 4, false));
      }
    } else if (co64 && co64.dataStart + 8 <= co64.end) {
      const cnt = view.getUint32(co64.dataStart + 4, false);
      for (let i = 0; i < cnt && co64.dataStart + 8 + i * 8 + 8 <= co64.end; i++) {
        const hi = view.getUint32(co64.dataStart + 8 + i * 8, false);
        const lo = view.getUint32(co64.dataStart + 12 + i * 8, false);
        chunkOffsets.push(hi * 4294967296 + lo);
      }
    }
    if (!chunkOffsets.length) continue;

    // 3. Sample-to-chunk mapping (stsc) -> byte offset of every sample
    const stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }> = [];
    if (stsc.dataStart + 8 <= stsc.end) {
      const cnt = view.getUint32(stsc.dataStart + 4, false);
      for (let i = 0; i < cnt && stsc.dataStart + 8 + i * 12 + 12 <= stsc.end; i++) {
        stscEntries.push({
          firstChunk: view.getUint32(stsc.dataStart + 8 + i * 12, false),
          samplesPerChunk: view.getUint32(stsc.dataStart + 12 + i * 12, false),
        });
      }
    }
    const sampleOffsets = new Float64Array(sampleCount);
    let sIdx = 0;
    for (let e = 0; e < stscEntries.length && sIdx < sampleCount; e++) {
      const firstChunk = stscEntries[e].firstChunk; // 1-based
      const nextFirstChunk = e + 1 < stscEntries.length ? stscEntries[e + 1].firstChunk : chunkOffsets.length + 1;
      const spc = stscEntries[e].samplesPerChunk;
      for (let c = firstChunk; c < nextFirstChunk && c <= chunkOffsets.length && sIdx < sampleCount; c++) {
        let curOff = chunkOffsets[c - 1];
        for (let k = 0; k < spc && sIdx < sampleCount; k++) {
          sampleOffsets[sIdx] = curOff;
          curOff += sampleSizes[sIdx];
          sIdx++;
        }
      }
    }
    if (sIdx < sampleCount) continue;

    // 4. Decoding timestamps & durations (stts)
    const sampleDts = new Float64Array(sampleCount);
    const sampleDurs = new Uint32Array(sampleCount);
    let dtsCursor = 0;
    let tIdx = 0;
    if (stts.dataStart + 8 <= stts.end) {
      const cnt = view.getUint32(stts.dataStart + 4, false);
      for (let i = 0; i < cnt && tIdx < sampleCount && stts.dataStart + 8 + i * 8 + 8 <= stts.end; i++) {
        const sc = view.getUint32(stts.dataStart + 8 + i * 8, false);
        const sd = view.getUint32(stts.dataStart + 12 + i * 8, false);
        for (let k = 0; k < sc && tIdx < sampleCount; k++) {
          sampleDts[tIdx] = dtsCursor;
          sampleDurs[tIdx] = sd;
          dtsCursor += sd;
          tIdx++;
        }
      }
    }

    // 5. Composition time offsets for B-frames (ctts)
    const sampleCto = new Int32Array(sampleCount);
    if (ctts && ctts.dataStart + 8 <= ctts.end) {
      const cttsVer = bytes[ctts.dataStart];
      const cnt = view.getUint32(ctts.dataStart + 4, false);
      let cIdx = 0;
      for (let i = 0; i < cnt && cIdx < sampleCount && ctts.dataStart + 8 + i * 8 + 8 <= ctts.end; i++) {
        const sc = view.getUint32(ctts.dataStart + 8 + i * 8, false);
        const off = cttsVer === 1
          ? view.getInt32(ctts.dataStart + 12 + i * 8, false)
          : view.getUint32(ctts.dataStart + 12 + i * 8, false);
        for (let k = 0; k < sc && cIdx < sampleCount; k++) {
          sampleCto[cIdx++] = off;
        }
      }
    }

    // 6. Sync / Keyframe table (stss)
    const keyframeSet = new Set<number>();
    if (stss && stss.dataStart + 8 <= stss.end) {
      const cnt = view.getUint32(stss.dataStart + 4, false);
      for (let i = 0; i < cnt && stss.dataStart + 8 + i * 4 + 4 <= stss.end; i++) {
        keyframeSet.add(view.getUint32(stss.dataStart + 8 + i * 4, false) - 1);
      }
    }

    // Normalize PTS baseline so earliest sample starts near 0
    let minPts = Number.POSITIVE_INFINITY;
    for (let i = 0; i < sampleCount; i++) {
      const p = sampleDts[i] + sampleCto[i];
      if (p < minPts) minPts = p;
    }
    const ptsShift = Number.isFinite(minPts) && minPts < 0 ? -minPts : 0;

    const samples: DemuxedSample[] = new Array(sampleCount);
    let boundsValid = true;
    for (let i = 0; i < sampleCount; i++) {
      const off = sampleOffsets[i];
      const sz = sampleSizes[i];
      if (off < 0 || off + sz > bytes.byteLength) {
        boundsValid = false;
        break;
      }
      const dtsUs = Math.round((sampleDts[i] / timescale) * 1_000_000);
      const ptsUs = Math.max(0, Math.round(((sampleDts[i] + sampleCto[i] + ptsShift) / timescale) * 1_000_000));
      const durationUs = Math.max(1, Math.round((sampleDurs[i] / timescale) * 1_000_000));
      samples[i] = {
        offset: off,
        size: sz,
        dtsUs,
        ptsUs,
        durationUs,
        isKeyframe: handlerType === "soun" ? true : (stss ? keyframeSet.has(i) : i === 0),
      };
    }
    if (!boundsValid) continue;

    // 7. Sample Description (stsd)
    if (stsd.dataStart + 16 > stsd.end) continue;
    const entryStart = stsd.dataStart + 8;
    const entryBoxes = iterBoxes(bytes, view, entryStart, stsd.end);
    const entry = entryBoxes[0];
    if (!entry) continue;

    if (handlerType === "vide" && !videoTrack) {
      if (entry.dataStart + 78 > entry.end) continue;
      const width = view.getUint16(entry.dataStart + 24, false);
      const height = view.getUint16(entry.dataStart + 26, false);
      const childBoxes = iterBoxes(bytes, view, entry.dataStart + 78, entry.end);
      const avcC = findBox(childBoxes, "avcC");
      const hvcC = findBox(childBoxes, "hvcC");
      let codec = "";
      let description: Uint8Array | null = null;
      if ((entry.type === "avc1" || entry.type === "avc3") && avcC) {
        description = bytes.slice(avcC.dataStart, avcC.end);
        codec = parseAvcCodecString(description);
      } else if ((entry.type === "hvc1" || entry.type === "hev1") && hvcC) {
        description = bytes.slice(hvcC.dataStart, hvcC.end);
        codec = parseHevcCodecString(description);
      }
      if (codec && description && width > 0 && height > 0) {
        const effDur = trackDurSec > 0 ? trackDurSec : movieDurationSec || 1;
        const fps = Math.max(10, Math.min(120, Math.round((sampleCount / effDur) * 100) / 100));
        videoTrack = {
          trackId,
          codec,
          width,
          height,
          rotationDeg,
          timescale,
          durationSec: effDur,
          fps,
          description,
          samples,
        };
      }
    } else if (handlerType === "soun" && !audioTrack) {
      if (entry.type !== "mp4a" || entry.dataStart + 28 > entry.end) continue;
      let channels = view.getUint16(entry.dataStart + 16, false) || 2;
      let sampleRate = view.getUint16(entry.dataStart + 24, false) || 48000;
      const childBoxes = iterBoxes(bytes, view, entry.dataStart + 28, entry.end);
      const esds = findBox(childBoxes, "esds");
      const asc = esds ? extractEsdsAudioSpecificConfig(bytes, esds.dataStart, esds.end) : null;
      const parsedAsc = parseAudioSpecificConfigInfo(asc);
      if (parsedAsc) {
        sampleRate = parsedAsc.sampleRate;
        channels = parsedAsc.channels;
      }
      audioTrack = {
        trackId,
        codec: "mp4a.40.2",
        sampleRate,
        numberOfChannels: channels,
        timescale,
        durationSec: trackDurSec > 0 ? trackDurSec : movieDurationSec || 1,
        description: asc,
        samples,
      };
    }
  }

  if (!videoTrack) return null;
  return {
    durationSec: movieDurationSec || videoTrack.durationSec,
    video: videoTrack,
    audio: audioTrack,
  };
}
