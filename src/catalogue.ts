// Your products. Add a new one by copying a block. Put photos in public/img.
// Stock: leave a size out of `soldOut` to keep it on sale. Real stock counts arrive with the backend.

export type Product = {
  slug: string;
  name: string;
  price: number; // pounds
  images: string[];
  sizes: string[];
  soldOut?: string[];
  description: string;
  details: string[];
  fit: string;
  /** Which World Series it belongs to, e.g. "01" */
  series: string;
};

export const products: Product[] = [
  {
    slug: "metic-oversized-tee",
    name: "METIC Oversized Tee",
    price: 30,
    images: ["img/oversized-tee.jpg"],
    sizes: ["S", "M", "L", "XL"],
    description: "The base layer of quiet ambition. Heavyweight black cotton, a boxy drop-shoulder cut and a single METIC wordmark across the chest. Nothing extra.",
    details: ["Heavyweight cotton", "Oversized, drop-shoulder fit", "Printed METIC wordmark"],
    fit: "Oversized. Take your usual size for the intended fit, or size down for something closer.",
    series: "02",
  },
  {
    slug: "metic-tank-top-rally",
    name: "Metic Tank Top - Rally",
    price: 30,
    images: ["img/rally-tank.jpg"],
    sizes: ["S", "M", "L", "XL"],
    description: "The Rally. A ribbed racer tank in cream with the METIC wordmark and star stitched at the chest. Built for movement and stillness.",
    details: ["Ribbed cotton", "Racer back, cropped length", "Embroidered wordmark and star"],
    fit: "Fitted. Size up for a relaxed fit.",
    series: "01",
  },
  {
    slug: "the-ace-metic-baby-tee",
    name: "The Ace - Metic Baby Tee",
    price: 30,
    images: ["img/the-ace.jpg"],
    sizes: ["S", "M", "L", "XL"],
    description: "The Ace. A black baby tee with a loud red METIC graphic. The quiet ones always land the first serve.",
    details: ["Soft cotton jersey", "Fitted baby tee cut", "Red METIC front graphic"],
    fit: "Fitted, slightly cropped. Size up for a relaxed fit.",
    series: "01",
  },
  {
    slug: "the-drop-shot-metic-baby-tee",
    name: "The Drop Shot - Metic Baby Tee",
    price: 30,
    images: ["img/drop-shot.jpg"],
    sizes: ["S", "M", "L", "XL"],
    description: "The Drop Shot. A white baby tee with the red METIC graphic. Soft touch, sharp intent.",
    details: ["Soft cotton jersey", "Fitted baby tee cut", "Red METIC front graphic"],
    fit: "Fitted, slightly cropped. Size up for a relaxed fit.",
    series: "01",
  },
];

export const findProduct = (slug: string) => products.find((p) => p.slug === slug);
