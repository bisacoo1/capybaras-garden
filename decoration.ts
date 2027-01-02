import decorCatalog from './assets_new/decoration/decor.json';
import { STAR_PASS_DECOR_ITEMS } from './starPassCatalog';
import { STAR_PASS_WEEK_ASSETS } from './starPassAssets';

export type DecorationCategory =
  | 'wallpapers'
  | 'floors'
  | 'rugs'
  | 'lamps'
  | 'plants'
  | 'paintings'
  | 'furniture';

export type PlacedDecorations = Record<DecorationCategory, string | null>;

export const DECORATION_SPOTS: readonly { category: DecorationCategory; label: string }[] = [
  { category: 'wallpapers', label: 'Wallpaper' },
  { category: 'floors', label: 'Floor' },
  { category: 'rugs', label: 'Rug' },
  { category: 'lamps', label: 'Lamp' },
  { category: 'plants', label: 'Plants' },
  { category: 'paintings', label: 'Paintings' },
  { category: 'furniture', label: 'Furniture' },
];

export const DECORATION_ASSETS: Record<string, number> = {
  cream_stripes: require('./assets_new/decoration/wallpapers/cream_stripes.png'),
  pink_flowers: require('./assets_new/decoration/wallpapers/pink_flowers.png'),
  mint_dots: require('./assets_new/decoration/wallpapers/mint_dots.png'),
  starry_blue: require('./assets_new/decoration/wallpapers/starry_blue.png'),
  oak: require('./assets_new/decoration/floors/oak.png'),
  dark_wood: require('./assets_new/decoration/floors/dark_wood.png'),
  checker_tile: require('./assets_new/decoration/floors/checker_tile.png'),
  green_carpet: require('./assets_new/decoration/floors/green_carpet.png'),
  red_rug: require('./assets_new/decoration/rugs/red_rug.png'),
  blue_rug: require('./assets_new/decoration/rugs/blue_rug.png'),
  flower_rug: require('./assets_new/decoration/rugs/flower_rug.png'),
  carrot_rug: require('./assets_new/decoration/rugs/carrot_rug.png'),
  yellow_lamp: require('./assets_new/decoration/lamps/yellow_lamp.png'),
  pink_lamp: require('./assets_new/decoration/lamps/pink_lamp.png'),
  mushroom_lamp: require('./assets_new/decoration/lamps/mushroom_lamp.png'),
  daisy_painting: require('./assets_new/decoration/paintings/daisy_painting.png'),
  meadow_painting: require('./assets_new/decoration/paintings/meadow_painting.png'),
  carrot_painting: require('./assets_new/decoration/paintings/carrot_painting.png'),
  cappy_portrait: require('./assets_new/decoration/paintings/cappy_portrait.png'),
  leafy_plant: require('./assets_new/decoration/plants/leafy_plant.png'),
  cactus: require('./assets_new/decoration/plants/cactus.png'),
  sunflower_pot: require('./assets_new/decoration/plants/sunflower_pot.png'),
  sofa: require('./assets_new/decoration/furniture/sofa.png'),
  bookshelf: require('./assets_new/decoration/furniture/bookshelf.png'),
  fireplace: require('./assets_new/decoration/furniture/fireplace.png'),
  wall_clock: require('./assets_new/decoration/furniture/wall_clock.png'),
  teddy_bear: require('./assets_new/decoration/furniture/teddy_bear.png'),
  fish_tank: require('./assets_new/decoration/furniture/fish_tank.png'),
  christmas_tree: require('./assets_new/decoration/christmas/christmas_tree.png'),
  stocking: require('./assets_new/decoration/christmas/stocking.png'),
  wreath: require('./assets_new/decoration/christmas/wreath.png'),
  gift_box: require('./assets_new/decoration/christmas/gift_box.png'),
};

for (const item of STAR_PASS_DECOR_ITEMS) {
  DECORATION_ASSETS[item.id] = STAR_PASS_WEEK_ASSETS[item.weekId].decor;
}

export type DecorationItem = {
  id: string;
  category: DecorationCategory;
  price: number;
  rewardOnly?: boolean;
};

const isDecorationCategory = (category: string): category is DecorationCategory =>
  DECORATION_SPOTS.some((spot) => spot.category === category);

export const DECORATION_ITEMS: DecorationItem[] = [
  ...decorCatalog.flatMap((item) => {
  if (
    !isDecorationCategory(item.category) ||
    !Object.prototype.hasOwnProperty.call(DECORATION_ASSETS, item.id)
  ) {
    return [];
  }
  return [{ id: item.id, category: item.category, price: item.price }];
  }),
  ...STAR_PASS_DECOR_ITEMS.map((item) => ({
    id: item.id,
    category: item.category as DecorationCategory,
    price: item.price,
    rewardOnly: true,
  })),
];

export const getDecorationItem = (id: string) =>
  DECORATION_ITEMS.find((item) => item.id === id);

export const createStarterDecorations = () => ({
  owned: DECORATION_ITEMS.filter((item) => item.price === 0 && !item.rewardOnly).map(
    (item) => item.id,
  ),
  placed: {
    wallpapers: 'cream_stripes',
    floors: 'oak',
    rugs: 'red_rug',
    lamps: 'yellow_lamp',
    plants: null,
    paintings: 'daisy_painting',
    furniture: null,
  } satisfies PlacedDecorations,
});
