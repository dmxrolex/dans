// DEV ONLY: fake Telegram gifts + simple animated Lottie stickers (our own
// drawing, not Telegram art) so the gift feature can be tested locally.
import { gzipSync } from 'node:zlib';

const ease = (n) => ({ i: { x: Array(n).fill(0.5), y: Array(n).fill(0.5) }, o: { x: Array(n).fill(0.5), y: Array(n).fill(0.5) } });
const anim = (frames) => ({ a: 1, k: frames.map(([t, s], i) => (i < frames.length - 1 ? { t, s, ...ease(s.length) } : { t, s })) });

function lottieBox(rgb, rgb2) {
  const fill = (c) => ({ ty: 'fl', c: { a: 0, k: [...c, 1] }, o: { a: 0, k: 100 } });
  const tr = { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } };
  return {
    v: '5.7.4', fr: 60, ip: 0, op: 120, w: 512, h: 512, nm: 'dev gift', ddd: 0, assets: [],
    layers: [{
      ddd: 0, ind: 1, ty: 4, nm: 'box', sr: 1, ip: 0, op: 120, st: 0, bm: 0, ao: 0,
      ks: {
        o: { a: 0, k: 100 },
        r: anim([[0, [-8]], [60, [8]], [120, [-8]]]),
        p: anim([[0, [256, 290, 0]], [30, [256, 250, 0]], [60, [256, 290, 0]], [90, [256, 250, 0]], [120, [256, 290, 0]]]),
        a: { a: 0, k: [0, 0, 0] },
        s: anim([[0, [100, 100, 100]], [60, [112, 112, 100]], [120, [100, 100, 100]]]),
      },
      shapes: [
        { ty: 'gr', it: [{ ty: 'rc', d: 1, p: { a: 0, k: [0, 40] }, s: { a: 0, k: [280, 220] }, r: { a: 0, k: 24 } }, fill(rgb), tr] },
        { ty: 'gr', it: [{ ty: 'rc', d: 1, p: { a: 0, k: [0, -90] }, s: { a: 0, k: [320, 70] }, r: { a: 0, k: 18 } }, fill(rgb2), tr] },
        { ty: 'gr', it: [{ ty: 'rc', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [50, 300] }, r: { a: 0, k: 8 } }, fill([1, 0.85, 0.25]), tr] },
        { ty: 'gr', it: [{ ty: 'el', d: 1, p: { a: 0, k: [-50, -150] }, s: { a: 0, k: [110, 80] } }, fill([1, 0.85, 0.25]), tr] },
        { ty: 'gr', it: [{ ty: 'el', d: 1, p: { a: 0, k: [50, -150] }, s: { a: 0, k: [110, 80] } }, fill([1, 0.85, 0.25]), tr] },
      ],
    }],
  };
}

const COLORS = {
  DEVFILE_red_box_0001: [[1, 0.24, 0.45], [0.85, 0.1, 0.3]],
  DEVFILE_blue_box_0002: [[0.2, 0.6, 1], [0.1, 0.35, 0.85]],
  DEVFILE_gold_box_0003: [[1, 0.75, 0.2], [0.9, 0.5, 0.1]],
};

const sticker = (id, emoji) => ({ file_id: id, file_unique_id: 'U' + id.slice(-12), is_animated: true, is_video: false, emoji, width: 512, height: 512 });

export function fakeUserGifts() {
  return {
    total_count: 4,
    gifts: [
      { type: 'regular', gift: { id: '111', sticker: sticker('DEVFILE_red_box_0001', '🎁'), star_count: 25 }, is_saved: true },
      { type: 'regular', gift: { id: '111', sticker: sticker('DEVFILE_red_box_0001', '🎁'), star_count: 25 }, is_saved: true },
      {
        type: 'unique',
        gift: {
          gift_id: '222', base_name: 'Neon Box', name: 'NeonBox-777', number: 777,
          model: { name: 'Gold Rush', sticker: sticker('DEVFILE_gold_box_0003', '🎁'), rarity_per_mille: 5, rarity: 'legendary' },
          symbol: { name: 'Star', sticker: sticker('DEVFILE_gold_box_0003', '⭐'), rarity_per_mille: 20 },
          backdrop: { name: 'Midnight', colors: { center_color: 0x5b3cc4, edge_color: 0x1a1040, symbol_color: 0xffffff, text_color: 0xffffff }, rarity_per_mille: 15 },
        },
        is_saved: true,
      },
      { type: 'regular', gift: { id: '333', sticker: sticker('DEVFILE_blue_box_0002', '💎'), star_count: 100 }, is_saved: true },
      {
        type: 'unique',
        gift: {
          gift_id: '444', base_name: 'Ice Cube', name: 'IceCube-42', number: 42,
          model: { name: 'Frost', sticker: sticker('DEVFILE_blue_box_0002', '🧊'), rarity_per_mille: 40 },
          symbol: { name: 'Snow', sticker: sticker('DEVFILE_blue_box_0002', '❄️'), rarity_per_mille: 30 },
          backdrop: { name: 'Ocean', colors: { center_color: 0x2a8ad8, edge_color: 0x0b2a55, symbol_color: 0xffffff, text_color: 0xffffff }, rarity_per_mille: 20 },
        },
        is_saved: true,
      },
    ],
  };
}

export function fakeFile(fileId) {
  const c = COLORS[fileId] || COLORS.DEVFILE_red_box_0001;
  return new Uint8Array(gzipSync(Buffer.from(JSON.stringify(lottieBox(c[0], c[1])))));
}
