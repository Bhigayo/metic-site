// Each World Series is a chapter. The newest "live" one sets the site's colour line and the home page hero.
// To launch Series 03: fill in its block, set status "live", and set 02 to "archived".

export type Series = {
  number: string;
  slug: string;
  name: string;
  status: "live" | "archived" | "studio";
  colour: string;
  image?: string;
  intro: string;
  story: string[];
};

export const allSeries: Series[] = [
  {
    number: "01",
    slug: "the-rally",
    name: "The Rally",
    status: "archived",
    colour: "#b3322b",
    image: "img/world-tank.jpg",
    intro: "The first chapter. Three pieces cut close to the body, named for the shots that win a point without raising a voice.",
    story: [
      "The Rally is where Metic started: a ribbed racer tank and two baby tees, The Ace and The Drop Shot. Tennis, filtered through quiet ambition.",
      "Small run. Made with intention. Worn by the ones who were here first.",
    ],
  },
  {
    number: "02",
    slug: "the-clubhouse",
    name: "The Clubhouse",
    status: "live",
    colour: "#2346d6",
    image: "img/hero.jpg",
    intro: "The second chapter. After the match, before the night. The members' room, in electric blue.",
    story: [
      "The Clubhouse is the room after the game: easy, put-together, a little exclusive. Heavier pieces, cleaner lines, and a colour that doesn't ask for attention but gets it anyway.",
      "For members who move quietly and arrive early.",
    ],
  },
  {
    number: "03",
    slug: "series-03",
    name: "In the studio",
    status: "studio",
    colour: "#151412",
    intro: "The next chapter is being made. Members hear first.",
    story: [],
  },
];

export const liveSeries = allSeries.find((s) => s.status === "live") ?? allSeries[0];
export const findSeries = (slug: string) => allSeries.find((s) => s.slug === slug);
