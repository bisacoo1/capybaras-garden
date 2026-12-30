const newYearTiles = {
  grass: require('./assets_new/capybara_newyear/tiles/grass.png'),
  flowers: require('./assets_new/capybara_newyear/tiles/grass_flowers.png'),
  soilDry: require('./assets_new/capybara_newyear/tiles/soil_dry.png'),
  soilWet: require('./assets_new/capybara_newyear/tiles/soil_wet.png'),
  stonePath: require('./assets_new/capybara_newyear/tiles/stone_path.png'),
  water1: require('./assets_new/capybara_newyear/tiles/water_1.png'),
  water2: require('./assets_new/capybara_newyear/tiles/water_2.png'),
  pondTopLeft: require('./assets_new/capybara_newyear/tiles/pond_corner_top_left.png'),
  pondTopRight: require('./assets_new/capybara_newyear/tiles/pond_corner_top_right.png'),
  pondBottomLeft: require('./assets_new/capybara_newyear/tiles/pond_corner_bottom_left.png'),
  pondBottomRight: require('./assets_new/capybara_newyear/tiles/pond_corner_bottom_right.png'),
  pondTop: require('./assets_new/capybara_newyear/tiles/pond_edge_top.png'),
  pondBottom: require('./assets_new/capybara_newyear/tiles/pond_edge_bottom.png'),
  pondLeft: require('./assets_new/capybara_newyear/tiles/pond_edge_left.png'),
  pondRight: require('./assets_new/capybara_newyear/tiles/pond_edge_right.png'),
} as const;

const newYearScenery = {
  christmas_tree: require('./assets_new/capybara_newyear/scenery/newyear_tree.png'),
  snowy_pine: require('./assets_new/capybara_newyear/scenery/snowy_pine.png'),
  snowman: require('./assets_new/capybara_newyear/scenery/snowman.png'),
  gift_pickup: require('./assets_new/winter_garden/items/gift_pickup.png'),
  lamp_post: require('./assets_new/capybara_newyear/scenery/lamp_post.png'),
  well: require('./assets_new/capybara_newyear/scenery/well.png'),
  mailbox: require('./assets_new/capybara_newyear/scenery/mailbox.png'),
  fence: require('./assets_new/capybara_newyear/scenery/fence.png'),
  apple_tree: require('./assets_new/capybara_newyear/scenery/apple_tree.png'),
  house: require('./assets_new/capybara_newyear/scenery/house.png'),
} as const;

export const NEW_YEAR_TILE_ASSETS = newYearTiles;
export const NEW_YEAR_SCENERY_ASSETS = newYearScenery;

export const NEW_YEAR_MENU_ASSETS = {
  background: require('./assets_new/capybara_newyear/menu/menu_background_newyear.png'),
  logo: require('./assets_new/capybara_newyear/menu/logo_newyear.png'),
  snowConfettiOverlay: require('./assets_new/capybara_newyear/effects/snow_confetti_overlay.png'),
} as const;

export const NEW_YEAR_GARDEN_ASSETS = {
  snowConfettiOverlay: require('./assets_new/capybara_newyear/effects/snow_confetti_overlay.png'),
  confetti: [
    require('./assets_new/capybara_newyear/effects/confetti_1.png'),
    require('./assets_new/capybara_newyear/effects/confetti_2.png'),
    require('./assets_new/capybara_newyear/effects/confetti_3.png'),
    require('./assets_new/capybara_newyear/effects/confetti_4.png'),
  ],
  lanternGold: require('./assets_new/capybara_newyear/decor/lantern_gold.png'),
  lanternPurple: require('./assets_new/capybara_newyear/decor/lantern_purple.png'),
  lanternRed: require('./assets_new/capybara_newyear/decor/lantern_red.png'),
  balloons: require('./assets_new/capybara_newyear/decor/balloons.png'),
  balloons2027: require('./assets_new/capybara_newyear/decor/balloons_2027.png'),
  banner: require('./assets_new/capybara_newyear/decor/banner_newyear.png'),
  partyTable: require('./assets_new/capybara_newyear/decor/party_table.png'),
  roundFruits: require('./assets_new/capybara_newyear/decor/round_fruits.png'),
  firecrackerString: require('./assets_new/capybara_newyear/decor/firecracker_string.png'),
} as const;

export const NEW_YEAR_COUNTDOWN_ASSETS = [
  require('./assets_new/capybara_newyear/countdown/num_0.png'),
  require('./assets_new/capybara_newyear/countdown/num_1.png'),
  require('./assets_new/capybara_newyear/countdown/num_2.png'),
  require('./assets_new/capybara_newyear/countdown/num_3.png'),
  require('./assets_new/capybara_newyear/countdown/num_4.png'),
  require('./assets_new/capybara_newyear/countdown/num_5.png'),
  require('./assets_new/capybara_newyear/countdown/num_6.png'),
  require('./assets_new/capybara_newyear/countdown/num_7.png'),
  require('./assets_new/capybara_newyear/countdown/num_8.png'),
  require('./assets_new/capybara_newyear/countdown/num_9.png'),
  require('./assets_new/capybara_newyear/countdown/num_10.png'),
] as const;

export const NEW_YEAR_UI_ASSETS = {
  btnNewYear: require('./assets_new/capybara_newyear/ui/btn_newyear.png'),
  btnTorotot: require('./assets_new/capybara_newyear/ui/btn_torotot.png'),
  countdownPanel: require('./assets_new/capybara_newyear/ui/countdown_panel.png'),
  rewardBox: require('./assets_new/capybara_newyear/ui/reward_box.png'),
} as const;

export const NEW_YEAR_ITEM_ASSETS = {
  torotot1: require('./assets_new/capybara_newyear/items/torotot_1.png'),
  torotot2: require('./assets_new/capybara_newyear/items/torotot_2.png'),
} as const;
