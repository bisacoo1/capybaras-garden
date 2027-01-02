import { STAR_PASS_WEEK_ASSETS } from './starPassAssets';
import { getStarPassItemId, STAR_PASS_WEEK_IDS } from './starPassRules';

import type { WardrobePose } from './wardrobe';
import type { GirlWardrobeAssets } from './girlWardrobe';

type PoseImages = readonly [
  number, number, number, number, number, number, number,
  number, number, number, number, number, number, number,
];

const makePoseSet = ([
  back_1, back_2, back_3, back_4,
  front_1, front_2, front_3, front_4,
  walk_1, walk_2, walk_3, walk_4,
  sitting, watering,
]: PoseImages): Record<WardrobePose, number> => ({
  back_1, back_2, back_3, back_4,
  front_1, front_2, front_3, front_4,
  walk_1, walk_2, walk_3, walk_4,
  sitting, watering,
});

export const GIRL_WARDROBE_BODY_ASSETS = makePoseSet([
  require('./assets_new/girl_capybara/body/back_1.png'), require('./assets_new/girl_capybara/body/back_2.png'), require('./assets_new/girl_capybara/body/back_3.png'), require('./assets_new/girl_capybara/body/back_4.png'),
  require('./assets_new/girl_capybara/body/front_1.png'), require('./assets_new/girl_capybara/body/front_2.png'), require('./assets_new/girl_capybara/body/front_3.png'), require('./assets_new/girl_capybara/body/front_4.png'),
  require('./assets_new/girl_capybara/body/walk_1.png'), require('./assets_new/girl_capybara/body/walk_2.png'), require('./assets_new/girl_capybara/body/walk_3.png'), require('./assets_new/girl_capybara/body/walk_4.png'),
  require('./assets_new/girl_capybara/body/sitting.png'), require('./assets_new/girl_capybara/body/watering.png'),
]);

const GIRL_ITEM_POSES: Record<string, PoseImages> = {
  denim_overall_skirt: [
    require('./assets_new/girl_capybara/dress/denim_overall_skirt/back_1.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/back_2.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/back_3.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/back_4.png'),
    require('./assets_new/girl_capybara/dress/denim_overall_skirt/front_1.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/front_2.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/front_3.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/front_4.png'),
    require('./assets_new/girl_capybara/dress/denim_overall_skirt/walk_1.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/walk_2.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/walk_3.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/walk_4.png'),
    require('./assets_new/girl_capybara/dress/denim_overall_skirt/sitting.png'), require('./assets_new/girl_capybara/dress/denim_overall_skirt/watering.png'),
  ],
  mint_blouse_skirt: [
    require('./assets_new/girl_capybara/dress/mint_blouse_skirt/back_1.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/back_2.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/back_3.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/back_4.png'),
    require('./assets_new/girl_capybara/dress/mint_blouse_skirt/front_1.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/front_2.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/front_3.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/front_4.png'),
    require('./assets_new/girl_capybara/dress/mint_blouse_skirt/walk_1.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/walk_2.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/walk_3.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/walk_4.png'),
    require('./assets_new/girl_capybara/dress/mint_blouse_skirt/sitting.png'), require('./assets_new/girl_capybara/dress/mint_blouse_skirt/watering.png'),
  ],
  pink_dress: [
    require('./assets_new/girl_capybara/dress/pink_dress/back_1.png'), require('./assets_new/girl_capybara/dress/pink_dress/back_2.png'), require('./assets_new/girl_capybara/dress/pink_dress/back_3.png'), require('./assets_new/girl_capybara/dress/pink_dress/back_4.png'),
    require('./assets_new/girl_capybara/dress/pink_dress/front_1.png'), require('./assets_new/girl_capybara/dress/pink_dress/front_2.png'), require('./assets_new/girl_capybara/dress/pink_dress/front_3.png'), require('./assets_new/girl_capybara/dress/pink_dress/front_4.png'),
    require('./assets_new/girl_capybara/dress/pink_dress/walk_1.png'), require('./assets_new/girl_capybara/dress/pink_dress/walk_2.png'), require('./assets_new/girl_capybara/dress/pink_dress/walk_3.png'), require('./assets_new/girl_capybara/dress/pink_dress/walk_4.png'),
    require('./assets_new/girl_capybara/dress/pink_dress/sitting.png'), require('./assets_new/girl_capybara/dress/pink_dress/watering.png'),
  ],
  princess_gown: [
    require('./assets_new/girl_capybara/dress/princess_gown/back_1.png'), require('./assets_new/girl_capybara/dress/princess_gown/back_2.png'), require('./assets_new/girl_capybara/dress/princess_gown/back_3.png'), require('./assets_new/girl_capybara/dress/princess_gown/back_4.png'),
    require('./assets_new/girl_capybara/dress/princess_gown/front_1.png'), require('./assets_new/girl_capybara/dress/princess_gown/front_2.png'), require('./assets_new/girl_capybara/dress/princess_gown/front_3.png'), require('./assets_new/girl_capybara/dress/princess_gown/front_4.png'),
    require('./assets_new/girl_capybara/dress/princess_gown/walk_1.png'), require('./assets_new/girl_capybara/dress/princess_gown/walk_2.png'), require('./assets_new/girl_capybara/dress/princess_gown/walk_3.png'), require('./assets_new/girl_capybara/dress/princess_gown/walk_4.png'),
    require('./assets_new/girl_capybara/dress/princess_gown/sitting.png'), require('./assets_new/girl_capybara/dress/princess_gown/watering.png'),
  ],
  sailor_dress: [
    require('./assets_new/girl_capybara/dress/sailor_dress/back_1.png'), require('./assets_new/girl_capybara/dress/sailor_dress/back_2.png'), require('./assets_new/girl_capybara/dress/sailor_dress/back_3.png'), require('./assets_new/girl_capybara/dress/sailor_dress/back_4.png'),
    require('./assets_new/girl_capybara/dress/sailor_dress/front_1.png'), require('./assets_new/girl_capybara/dress/sailor_dress/front_2.png'), require('./assets_new/girl_capybara/dress/sailor_dress/front_3.png'), require('./assets_new/girl_capybara/dress/sailor_dress/front_4.png'),
    require('./assets_new/girl_capybara/dress/sailor_dress/walk_1.png'), require('./assets_new/girl_capybara/dress/sailor_dress/walk_2.png'), require('./assets_new/girl_capybara/dress/sailor_dress/walk_3.png'), require('./assets_new/girl_capybara/dress/sailor_dress/walk_4.png'),
    require('./assets_new/girl_capybara/dress/sailor_dress/sitting.png'), require('./assets_new/girl_capybara/dress/sailor_dress/watering.png'),
  ],
  strawberry_dress: [
    require('./assets_new/girl_capybara/dress/strawberry_dress/back_1.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/back_2.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/back_3.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/back_4.png'),
    require('./assets_new/girl_capybara/dress/strawberry_dress/front_1.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/front_2.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/front_3.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/front_4.png'),
    require('./assets_new/girl_capybara/dress/strawberry_dress/walk_1.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/walk_2.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/walk_3.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/walk_4.png'),
    require('./assets_new/girl_capybara/dress/strawberry_dress/sitting.png'), require('./assets_new/girl_capybara/dress/strawberry_dress/watering.png'),
  ],
  sunflower_sundress: [
    require('./assets_new/girl_capybara/dress/sunflower_sundress/back_1.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/back_2.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/back_3.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/back_4.png'),
    require('./assets_new/girl_capybara/dress/sunflower_sundress/front_1.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/front_2.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/front_3.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/front_4.png'),
    require('./assets_new/girl_capybara/dress/sunflower_sundress/walk_1.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/walk_2.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/walk_3.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/walk_4.png'),
    require('./assets_new/girl_capybara/dress/sunflower_sundress/sitting.png'), require('./assets_new/girl_capybara/dress/sunflower_sundress/watering.png'),
  ],
  winter_coat: [
    require('./assets_new/girl_capybara/dress/winter_coat/back_1.png'), require('./assets_new/girl_capybara/dress/winter_coat/back_2.png'), require('./assets_new/girl_capybara/dress/winter_coat/back_3.png'), require('./assets_new/girl_capybara/dress/winter_coat/back_4.png'),
    require('./assets_new/girl_capybara/dress/winter_coat/front_1.png'), require('./assets_new/girl_capybara/dress/winter_coat/front_2.png'), require('./assets_new/girl_capybara/dress/winter_coat/front_3.png'), require('./assets_new/girl_capybara/dress/winter_coat/front_4.png'),
    require('./assets_new/girl_capybara/dress/winter_coat/walk_1.png'), require('./assets_new/girl_capybara/dress/winter_coat/walk_2.png'), require('./assets_new/girl_capybara/dress/winter_coat/walk_3.png'), require('./assets_new/girl_capybara/dress/winter_coat/walk_4.png'),
    require('./assets_new/girl_capybara/dress/winter_coat/sitting.png'), require('./assets_new/girl_capybara/dress/winter_coat/watering.png'),
  ],
  xmas_dress: [
    require('./assets_new/girl_capybara/dress/xmas_dress/back_1.png'), require('./assets_new/girl_capybara/dress/xmas_dress/back_2.png'), require('./assets_new/girl_capybara/dress/xmas_dress/back_3.png'), require('./assets_new/girl_capybara/dress/xmas_dress/back_4.png'),
    require('./assets_new/girl_capybara/dress/xmas_dress/front_1.png'), require('./assets_new/girl_capybara/dress/xmas_dress/front_2.png'), require('./assets_new/girl_capybara/dress/xmas_dress/front_3.png'), require('./assets_new/girl_capybara/dress/xmas_dress/front_4.png'),
    require('./assets_new/girl_capybara/dress/xmas_dress/walk_1.png'), require('./assets_new/girl_capybara/dress/xmas_dress/walk_2.png'), require('./assets_new/girl_capybara/dress/xmas_dress/walk_3.png'), require('./assets_new/girl_capybara/dress/xmas_dress/walk_4.png'),
    require('./assets_new/girl_capybara/dress/xmas_dress/sitting.png'), require('./assets_new/girl_capybara/dress/xmas_dress/watering.png'),
  ],
  yellow_raincoat: [
    require('./assets_new/girl_capybara/dress/yellow_raincoat/back_1.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/back_2.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/back_3.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/back_4.png'),
    require('./assets_new/girl_capybara/dress/yellow_raincoat/front_1.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/front_2.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/front_3.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/front_4.png'),
    require('./assets_new/girl_capybara/dress/yellow_raincoat/walk_1.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/walk_2.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/walk_3.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/walk_4.png'),
    require('./assets_new/girl_capybara/dress/yellow_raincoat/sitting.png'), require('./assets_new/girl_capybara/dress/yellow_raincoat/watering.png'),
  ],
  handbag: [
    require('./assets_new/girl_capybara/accessory/handbag/back_1.png'), require('./assets_new/girl_capybara/accessory/handbag/back_2.png'), require('./assets_new/girl_capybara/accessory/handbag/back_3.png'), require('./assets_new/girl_capybara/accessory/handbag/back_4.png'),
    require('./assets_new/girl_capybara/accessory/handbag/front_1.png'), require('./assets_new/girl_capybara/accessory/handbag/front_2.png'), require('./assets_new/girl_capybara/accessory/handbag/front_3.png'), require('./assets_new/girl_capybara/accessory/handbag/front_4.png'),
    require('./assets_new/girl_capybara/accessory/handbag/walk_1.png'), require('./assets_new/girl_capybara/accessory/handbag/walk_2.png'), require('./assets_new/girl_capybara/accessory/handbag/walk_3.png'), require('./assets_new/girl_capybara/accessory/handbag/walk_4.png'),
    require('./assets_new/girl_capybara/accessory/handbag/sitting.png'), require('./assets_new/girl_capybara/accessory/handbag/watering.png'),
  ],
  heart_glasses: [
    require('./assets_new/girl_capybara/accessory/heart_glasses/back_1.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/back_2.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/back_3.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/back_4.png'),
    require('./assets_new/girl_capybara/accessory/heart_glasses/front_1.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/front_2.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/front_3.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/front_4.png'),
    require('./assets_new/girl_capybara/accessory/heart_glasses/walk_1.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/walk_2.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/walk_3.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/walk_4.png'),
    require('./assets_new/girl_capybara/accessory/heart_glasses/sitting.png'), require('./assets_new/girl_capybara/accessory/heart_glasses/watering.png'),
  ],
  pearl_necklace: [
    require('./assets_new/girl_capybara/accessory/pearl_necklace/back_1.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/back_2.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/back_3.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/back_4.png'),
    require('./assets_new/girl_capybara/accessory/pearl_necklace/front_1.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/front_2.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/front_3.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/front_4.png'),
    require('./assets_new/girl_capybara/accessory/pearl_necklace/walk_1.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/walk_2.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/walk_3.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/walk_4.png'),
    require('./assets_new/girl_capybara/accessory/pearl_necklace/sitting.png'), require('./assets_new/girl_capybara/accessory/pearl_necklace/watering.png'),
  ],
  blue_bow: [
    require('./assets_new/girl_capybara/head/blue_bow/back_1.png'), require('./assets_new/girl_capybara/head/blue_bow/back_2.png'), require('./assets_new/girl_capybara/head/blue_bow/back_3.png'), require('./assets_new/girl_capybara/head/blue_bow/back_4.png'),
    require('./assets_new/girl_capybara/head/blue_bow/front_1.png'), require('./assets_new/girl_capybara/head/blue_bow/front_2.png'), require('./assets_new/girl_capybara/head/blue_bow/front_3.png'), require('./assets_new/girl_capybara/head/blue_bow/front_4.png'),
    require('./assets_new/girl_capybara/head/blue_bow/walk_1.png'), require('./assets_new/girl_capybara/head/blue_bow/walk_2.png'), require('./assets_new/girl_capybara/head/blue_bow/walk_3.png'), require('./assets_new/girl_capybara/head/blue_bow/walk_4.png'),
    require('./assets_new/girl_capybara/head/blue_bow/sitting.png'), require('./assets_new/girl_capybara/head/blue_bow/watering.png'),
  ],
  flower_crown: [
    require('./assets_new/girl_capybara/head/flower_crown/back_1.png'), require('./assets_new/girl_capybara/head/flower_crown/back_2.png'), require('./assets_new/girl_capybara/head/flower_crown/back_3.png'), require('./assets_new/girl_capybara/head/flower_crown/back_4.png'),
    require('./assets_new/girl_capybara/head/flower_crown/front_1.png'), require('./assets_new/girl_capybara/head/flower_crown/front_2.png'), require('./assets_new/girl_capybara/head/flower_crown/front_3.png'), require('./assets_new/girl_capybara/head/flower_crown/front_4.png'),
    require('./assets_new/girl_capybara/head/flower_crown/walk_1.png'), require('./assets_new/girl_capybara/head/flower_crown/walk_2.png'), require('./assets_new/girl_capybara/head/flower_crown/walk_3.png'), require('./assets_new/girl_capybara/head/flower_crown/walk_4.png'),
    require('./assets_new/girl_capybara/head/flower_crown/sitting.png'), require('./assets_new/girl_capybara/head/flower_crown/watering.png'),
  ],
  hair_clips: [
    require('./assets_new/girl_capybara/head/hair_clips/back_1.png'), require('./assets_new/girl_capybara/head/hair_clips/back_2.png'), require('./assets_new/girl_capybara/head/hair_clips/back_3.png'), require('./assets_new/girl_capybara/head/hair_clips/back_4.png'),
    require('./assets_new/girl_capybara/head/hair_clips/front_1.png'), require('./assets_new/girl_capybara/head/hair_clips/front_2.png'), require('./assets_new/girl_capybara/head/hair_clips/front_3.png'), require('./assets_new/girl_capybara/head/hair_clips/front_4.png'),
    require('./assets_new/girl_capybara/head/hair_clips/walk_1.png'), require('./assets_new/girl_capybara/head/hair_clips/walk_2.png'), require('./assets_new/girl_capybara/head/hair_clips/walk_3.png'), require('./assets_new/girl_capybara/head/hair_clips/walk_4.png'),
    require('./assets_new/girl_capybara/head/hair_clips/sitting.png'), require('./assets_new/girl_capybara/head/hair_clips/watering.png'),
  ],
  pink_bow: [
    require('./assets_new/girl_capybara/head/pink_bow/back_1.png'), require('./assets_new/girl_capybara/head/pink_bow/back_2.png'), require('./assets_new/girl_capybara/head/pink_bow/back_3.png'), require('./assets_new/girl_capybara/head/pink_bow/back_4.png'),
    require('./assets_new/girl_capybara/head/pink_bow/front_1.png'), require('./assets_new/girl_capybara/head/pink_bow/front_2.png'), require('./assets_new/girl_capybara/head/pink_bow/front_3.png'), require('./assets_new/girl_capybara/head/pink_bow/front_4.png'),
    require('./assets_new/girl_capybara/head/pink_bow/walk_1.png'), require('./assets_new/girl_capybara/head/pink_bow/walk_2.png'), require('./assets_new/girl_capybara/head/pink_bow/walk_3.png'), require('./assets_new/girl_capybara/head/pink_bow/walk_4.png'),
    require('./assets_new/girl_capybara/head/pink_bow/sitting.png'), require('./assets_new/girl_capybara/head/pink_bow/watering.png'),
  ],
  ribbon_sunhat: [
    require('./assets_new/girl_capybara/head/ribbon_sunhat/back_1.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/back_2.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/back_3.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/back_4.png'),
    require('./assets_new/girl_capybara/head/ribbon_sunhat/front_1.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/front_2.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/front_3.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/front_4.png'),
    require('./assets_new/girl_capybara/head/ribbon_sunhat/walk_1.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/walk_2.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/walk_3.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/walk_4.png'),
    require('./assets_new/girl_capybara/head/ribbon_sunhat/sitting.png'), require('./assets_new/girl_capybara/head/ribbon_sunhat/watering.png'),
  ],
  tiara: [
    require('./assets_new/girl_capybara/head/tiara/back_1.png'), require('./assets_new/girl_capybara/head/tiara/back_2.png'), require('./assets_new/girl_capybara/head/tiara/back_3.png'), require('./assets_new/girl_capybara/head/tiara/back_4.png'),
    require('./assets_new/girl_capybara/head/tiara/front_1.png'), require('./assets_new/girl_capybara/head/tiara/front_2.png'), require('./assets_new/girl_capybara/head/tiara/front_3.png'), require('./assets_new/girl_capybara/head/tiara/front_4.png'),
    require('./assets_new/girl_capybara/head/tiara/walk_1.png'), require('./assets_new/girl_capybara/head/tiara/walk_2.png'), require('./assets_new/girl_capybara/head/tiara/walk_3.png'), require('./assets_new/girl_capybara/head/tiara/walk_4.png'),
    require('./assets_new/girl_capybara/head/tiara/sitting.png'), require('./assets_new/girl_capybara/head/tiara/watering.png'),
  ],
  xmas_bow_hat: [
    require('./assets_new/girl_capybara/head/xmas_bow_hat/back_1.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/back_2.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/back_3.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/back_4.png'),
    require('./assets_new/girl_capybara/head/xmas_bow_hat/front_1.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/front_2.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/front_3.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/front_4.png'),
    require('./assets_new/girl_capybara/head/xmas_bow_hat/walk_1.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/walk_2.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/walk_3.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/walk_4.png'),
    require('./assets_new/girl_capybara/head/xmas_bow_hat/sitting.png'), require('./assets_new/girl_capybara/head/xmas_bow_hat/watering.png'),
  ],
  // New Year items reuse the boy pose art (same 384x384 canvas, alignment verified on the girl body).
  party_hat_red: [
    require('./assets_new/capybara_newyear/wear/party_hat_red/back_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/back_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/back_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/back_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_red/front_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/front_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/front_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/front_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_red/walk_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/walk_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/walk_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/walk_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_red/sitting.png'), require('./assets_new/capybara_newyear/wear/party_hat_red/watering.png'),
  ],
  party_hat_blue: [
    require('./assets_new/capybara_newyear/wear/party_hat_blue/back_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/back_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/back_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/back_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_blue/front_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/front_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/front_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/front_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_blue/walk_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/walk_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/walk_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/walk_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_blue/sitting.png'), require('./assets_new/capybara_newyear/wear/party_hat_blue/watering.png'),
  ],
  party_hat_purple: [
    require('./assets_new/capybara_newyear/wear/party_hat_purple/back_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/back_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/back_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/back_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_purple/front_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/front_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/front_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/front_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_purple/walk_1.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/walk_2.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/walk_3.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/walk_4.png'),
    require('./assets_new/capybara_newyear/wear/party_hat_purple/sitting.png'), require('./assets_new/capybara_newyear/wear/party_hat_purple/watering.png'),
  ],
  star_glasses: [
    require('./assets_new/capybara_newyear/wear/star_glasses/back_1.png'), require('./assets_new/capybara_newyear/wear/star_glasses/back_2.png'), require('./assets_new/capybara_newyear/wear/star_glasses/back_3.png'), require('./assets_new/capybara_newyear/wear/star_glasses/back_4.png'),
    require('./assets_new/capybara_newyear/wear/star_glasses/front_1.png'), require('./assets_new/capybara_newyear/wear/star_glasses/front_2.png'), require('./assets_new/capybara_newyear/wear/star_glasses/front_3.png'), require('./assets_new/capybara_newyear/wear/star_glasses/front_4.png'),
    require('./assets_new/capybara_newyear/wear/star_glasses/walk_1.png'), require('./assets_new/capybara_newyear/wear/star_glasses/walk_2.png'), require('./assets_new/capybara_newyear/wear/star_glasses/walk_3.png'), require('./assets_new/capybara_newyear/wear/star_glasses/walk_4.png'),
    require('./assets_new/capybara_newyear/wear/star_glasses/sitting.png'), require('./assets_new/capybara_newyear/wear/star_glasses/watering.png'),
  ],
  gold_crown_2027: [
    require('./assets_new/capybara_newyear/wear/gold_crown_2027/back_1.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/back_2.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/back_3.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/back_4.png'),
    require('./assets_new/capybara_newyear/wear/gold_crown_2027/front_1.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/front_2.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/front_3.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/front_4.png'),
    require('./assets_new/capybara_newyear/wear/gold_crown_2027/walk_1.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/walk_2.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/walk_3.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/walk_4.png'),
    require('./assets_new/capybara_newyear/wear/gold_crown_2027/sitting.png'), require('./assets_new/capybara_newyear/wear/gold_crown_2027/watering.png'),
  ],
};

export const GIRL_WARDROBE_ITEM_ASSETS: GirlWardrobeAssets = Object.fromEntries(
  Object.entries(GIRL_ITEM_POSES).map(([id, images]) => [id, makePoseSet(images)]),
);

export const GIRL_WARDROBE_ICON_ASSETS: Record<string, number> = {
  denim_overall_skirt: require('./assets_new/girl_capybara/shop_icons/denim_overall_skirt.png'),
  mint_blouse_skirt: require('./assets_new/girl_capybara/shop_icons/mint_blouse_skirt.png'),
  pink_dress: require('./assets_new/girl_capybara/shop_icons/pink_dress.png'),
  princess_gown: require('./assets_new/girl_capybara/shop_icons/princess_gown.png'),
  sailor_dress: require('./assets_new/girl_capybara/shop_icons/sailor_dress.png'),
  strawberry_dress: require('./assets_new/girl_capybara/shop_icons/strawberry_dress.png'),
  sunflower_sundress: require('./assets_new/girl_capybara/shop_icons/sunflower_sundress.png'),
  winter_coat: require('./assets_new/girl_capybara/shop_icons/winter_coat.png'),
  xmas_dress: require('./assets_new/girl_capybara/shop_icons/xmas_dress.png'),
  yellow_raincoat: require('./assets_new/girl_capybara/shop_icons/yellow_raincoat.png'),
  handbag: require('./assets_new/girl_capybara/shop_icons/handbag.png'),
  heart_glasses: require('./assets_new/girl_capybara/shop_icons/heart_glasses.png'),
  pearl_necklace: require('./assets_new/girl_capybara/shop_icons/pearl_necklace.png'),
  blue_bow: require('./assets_new/girl_capybara/shop_icons/blue_bow.png'),
  flower_crown: require('./assets_new/girl_capybara/shop_icons/flower_crown.png'),
  hair_clips: require('./assets_new/girl_capybara/shop_icons/hair_clips.png'),
  pink_bow: require('./assets_new/girl_capybara/shop_icons/pink_bow.png'),
  ribbon_sunhat: require('./assets_new/girl_capybara/shop_icons/ribbon_sunhat.png'),
  tiara: require('./assets_new/girl_capybara/shop_icons/tiara.png'),
  xmas_bow_hat: require('./assets_new/girl_capybara/shop_icons/xmas_bow_hat.png'),
  party_hat_red: require('./assets_new/wardrobe/icons/newyear_party_hat_red.png'),
  party_hat_blue: require('./assets_new/wardrobe/icons/newyear_party_hat_blue.png'),
  party_hat_purple: require('./assets_new/wardrobe/icons/newyear_party_hat_purple.png'),
  star_glasses: require('./assets_new/wardrobe/icons/newyear_star_glasses.png'),
  gold_crown_2027: require('./assets_new/wardrobe/icons/newyear_gold_crown_2027.png'),
};

// Weekly Star Pass reward outfits (shared art, fits the girl capybara too).

for (const weekId of STAR_PASS_WEEK_IDS) {
  const weekAssets = STAR_PASS_WEEK_ASSETS[weekId];
  for (const tier of ['normal', 'deluxe'] as const) {
    for (const slot of ['head', 'dress'] as const) {
      const id = getStarPassItemId(weekId, tier, slot);
      GIRL_WARDROBE_ITEM_ASSETS[id] = weekAssets.outfits[tier][slot];
      GIRL_WARDROBE_ICON_ASSETS[id] = weekAssets.icons[`${tier}_${slot}`];
    }
  }
}
