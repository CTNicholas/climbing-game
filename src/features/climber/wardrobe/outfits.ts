export const tops = [
  { id: 'team', label: 'Team wool' },
  { id: 'alpine', label: 'Alpine knit' },
  { id: 'glacier', label: 'Glacier fleece' },
  { id: 'oat', label: 'Oatmeal rib' },
  { id: 'ochre', label: 'Ochre stripe' },
] as const

export const trousers = [
  { id: 'indigo', label: 'Indigo twill' },
  { id: 'sand', label: 'Sand canvas' },
  { id: 'lichen', label: 'Lichen canvas' },
  { id: 'graphite', label: 'Graphite shell' },
] as const

export type Outfit = {
  top: (typeof tops)[number]['id']
  trousers: (typeof trousers)[number]['id']
}

export const teamKit: Outfit = { top: 'team', trousers: 'indigo' }

export type Dye = {
  main: number
  trim?: number
  panel?: number
  piping?: number
  knit?: readonly number[]
  stripes?: readonly [number, number, number]
  ribbed?: boolean
  sheen?: number
  grain?: number
}

const fir = [0x335445, 0x233e39, 0xb9a482, 0xe1d4b5, 0xa35937, 0xc8844e, 0x677969]
const madder = [0x96442f, 0x632d29, 0xccaa81, 0xe8dec6, 0x294759, 0x588192, 0xb67146]

export const trouserDye: Record<Outfit['trousers'], Dye> = {
  indigo: { main: 0x27374c },
  sand: { main: 0xac825a, trim: 0x7d5f46, panel: 0x8a6243, grain: 0.97 },
  lichen: { main: 0x677451, trim: 0x2f4132, panel: 0x324039, grain: 1.01 },
  graphite: { main: 0x33383f, trim: 0x1d2026, panel: 0x171d26, piping: 0xbd693d, grain: 0.49 },
}

export function topDye(top: Outfit['top'], guest: boolean): Dye {
  const yarn = guest ? madder : fir
  const wool = { main: yarn[0], sheen: guest ? 0xe5b99e : 0xb3c8bf }
  switch (top) {
    case 'team':
      return wool
    case 'alpine':
      return { ...wool, knit: yarn, trim: yarn[1], piping: yarn[2] }
    case 'glacier':
      return {
        main: 0x386f97,
        trim: 0x192f40,
        panel: 0x213c59,
        piping: 0x91c5cb,
        sheen: 0xa3cddd,
        grain: 0.55,
      }
    case 'oat':
      return { main: 0xcfc0a5, trim: 0x9d876b, ribbed: true, sheen: 0xf1d9b5, grain: 1.06 }
    case 'ochre':
      return {
        main: 0xca8336,
        trim: 0x88421e,
        stripes: [0xf0d69e, 0x943929, 0x313e49],
        sheen: 0xebbf8a,
      }
  }
}
