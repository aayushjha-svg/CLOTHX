/**
 * Single source of truth for VÉRNE virtual showroom brand identity and catalog.
 * Edit names, prices, descriptions, colors, or plug in custom GLB model URLs here.
 */

export type ProductSize = 'S' | 'M' | 'L' | 'XL';

export type FabricType = 'jersey' | 'fleece' | 'wool' | 'poplin' | 'silk' | 'boucle' | 'linen';

export type GarmentType =
  | 'tshirt'
  | 'hoodie'
  | 'overcoat'
  | 'shirt'
  | 'dress'
  | 'bomber'
  | 'overshirt';

export interface ProductColor {
  name: string;
  hex: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  type: GarmentType;
  fabric: FabricType;
  price: number;
  shortDescription: string;
  fabricDetail: string;
  /** Optional path to a custom .glb file; falls back to sculpted procedural 3D garment */
  modelUrl?: string;
  defaultColorIndex: number;
  colors: ProductColor[];
  sizes: ProductSize[];
}

export const BRAND_CONFIG = {
  name: 'VÉRNE',
  collectionLabel: 'Collection 04 — Virtual Showroom',
  currencySymbol: '$',
  accentColor: '#1F4268',
  city: 'Copenhagen & Paris',
  email: 'atelier@verne-studio.com',
  aboutParagraphs: [
    'VÉRNE crafts restrained everyday garments defined by tactile natural fibers, considered drape, and architectural proportion. Every piece is developed between our Copenhagen pattern room and family-run mills in Biella and Porto.',
    'Explore the rail directly in 3D: drag to glide along the collection, click any garment to bring it forward for a 360° close look, switch colorways in real time, and reserve your size.',
  ],
  atelierDetails: [
    { label: 'Collection', value: '7 core permanent pieces' },
    { label: 'Mills', value: 'Biella wool, Porto jersey, Como silk' },
    { label: 'Sizing', value: 'Relaxed tailored fit (S – XL)' },
    { label: 'Shipping', value: 'Complimentary carbon-neutral express' },
  ],
};

export const PRODUCTS: Product[] = [
  {
    id: 'heavyweight-box-tee',
    name: 'Boxy Studio Tee',
    category: 'Jersey',
    type: 'tshirt',
    fabric: 'jersey',
    price: 85,
    shortDescription:
      'Relaxed drop-shoulder tee cut from dense combed cotton jersey with structured collar rib and minimalist front typography.',
    fabricDetail: '290gsm Portuguese organic cotton jersey',
    defaultColorIndex: 0,
    colors: [
      { name: 'Chalk White', hex: '#F3F1EC' },
      { name: 'Ink Black', hex: '#262626' },
      { name: 'Prussian Slate', hex: '#2B4865' },
      { name: 'Muted Sage', hex: '#7D8C7D' },
      { name: 'Clay Rose', hex: '#B58E88' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'loopback-studio-hoodie',
    name: 'Loopback Archive Hoodie',
    category: 'Fleece',
    type: 'hoodie',
    fabric: 'fleece',
    price: 165,
    shortDescription:
      'Heavyweight loopback fleece hoodie featuring a double-layered sculpted hood, kangaroo pocket, and understated studio chest mark.',
    fabricDetail: '480gsm brushed cotton loopback fleece',
    defaultColorIndex: 0,
    colors: [
      { name: 'Warm Ash', hex: '#CFCBC2' },
      { name: 'Deep Navy', hex: '#203247' },
      { name: 'Charcoal', hex: '#343433' },
      { name: 'Forest Moss', hex: '#3E5245' },
      { name: 'Oxblood', hex: '#5D2E32' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'tailored-wool-overcoat',
    name: 'Biella Wool Overcoat',
    category: 'Outerwear',
    type: 'overcoat',
    fabric: 'wool',
    price: 490,
    shortDescription:
      'Single-breasted architectural overcoat tailored with notched lapels, concealed horn buttons, and a fluid rear vent.',
    fabricDetail: '100% virgin Italian double-faced wool',
    defaultColorIndex: 0,
    colors: [
      { name: 'Camel Sand', hex: '#B89D7A' },
      { name: 'Midnight Ink', hex: '#222832' },
      { name: 'Espresso', hex: '#43352D' },
      { name: 'Heather Grey', hex: '#7D7D7B' },
      { name: 'Deep Olive', hex: '#4C5040' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'crisp-poplin-shirt',
    name: 'Architectural Poplin Shirt',
    category: 'Shirting',
    type: 'shirt',
    fabric: 'poplin',
    price: 145,
    shortDescription:
      'Crisp long-staple cotton poplin shirt with a clean concealed placket, curved hem, and tonal embroidered pocket motif.',
    fabricDetail: '140gsm compact Italian cotton poplin',
    defaultColorIndex: 0,
    colors: [
      { name: 'Optic Ivory', hex: '#F6F5F0' },
      { name: 'Glacier Blue', hex: '#A9BFCF' },
      { name: 'Stone Grey', hex: '#BAB8B1' },
      { name: 'Midnight Navy', hex: '#25354A' },
      { name: 'Pale Sand', hex: '#DDD4C3' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'bias-silk-slip-dress',
    name: 'Bias-Cut Silk Dress',
    category: 'Dresses',
    type: 'dress',
    fabric: 'silk',
    price: 320,
    shortDescription:
      'Fluid ankle-skimming slip dress cut on the bias from luminous mulberry silk charmeuse that catches soft studio light.',
    fabricDetail: '22mm Como mulberry silk charmeuse',
    defaultColorIndex: 0,
    colors: [
      { name: 'Deep Cobalt', hex: '#244A6F' },
      { name: 'Champagne', hex: '#DFD2BE' },
      { name: 'Noir Satin', hex: '#242426' },
      { name: 'Dusty Plum', hex: '#634A54' },
      { name: 'Seafoam', hex: '#8CA39E' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'atelier-varsity-bomber',
    name: 'Atelier Varsity Bomber',
    category: 'Outerwear',
    type: 'bomber',
    fabric: 'boucle',
    price: 360,
    shortDescription:
      'Cropped boxy bomber crafted in tactile bouclé wool with matte snap closure, ribbed knit trim, and tonal chest crest.',
    fabricDetail: 'Textured bouclé wool blend · Satin lining',
    defaultColorIndex: 0,
    colors: [
      { name: 'Obsidian', hex: '#292A2D' },
      { name: 'Prussian Blue', hex: '#1F4268' },
      { name: 'Warm Cream', hex: '#E4DFD4' },
      { name: 'Burgundy', hex: '#5D2B31' },
      { name: 'Pine Green', hex: '#2F463B' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    id: 'washed-linen-overshirt',
    name: 'Washed Linen Overshirt',
    category: 'Layering',
    type: 'overshirt',
    fabric: 'linen',
    price: 195,
    shortDescription:
      'Breathable garment-dyed linen overshirt designed for effortless transitional layering, complete with twin chest patch pockets.',
    fabricDetail: '240gsm stone-washed Belgian linen',
    defaultColorIndex: 0,
    colors: [
      { name: 'Raw Oat', hex: '#D4C8B4' },
      { name: 'Slate Indigo', hex: '#415569' },
      { name: 'Washed Olive', hex: '#666B54' },
      { name: 'Warm Terracotta', hex: '#9E6B55' },
      { name: 'Chalk Grey', hex: '#C4C2BC' },
    ],
    sizes: ['S', 'M', 'L', 'XL'],
  },
];
