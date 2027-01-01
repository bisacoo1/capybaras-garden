// Text for the in-game "How to play" guide. Kept free of native imports so Node tests can check it
// against the real screens (see tutorialContent.test.mjs).

export type TutorialStep = { title: string; body: string };

export const TUTORIAL_STEPS: readonly TutorialStep[] = [
  {
    title: 'Welcome to the garden',
    body: 'Cappy the capybara looks after a little garden. Grow crops, sell them for coins, and make the house cozy.',
  },
  {
    title: 'Walking around',
    body: 'Tap a walkable spot and Cappy walks there. Tap a plot and Cappy walks beside it and faces it. Walk Cappy into the house from the door.',
  },
  {
    title: 'Plant a seed',
    body: 'Pick a seed in your inventory bag, face an empty plot, and tap the plant button. The button is labelled with the seed you picked.',
  },
  {
    title: 'Water to grow',
    body: 'Each crop grows in two stages. Water the plot Cappy faces when it needs water. Once the water timer ends, the crop moves to the next stage. Watering again starts the next stage.',
  },
  {
    title: 'Harvest',
    body: 'When a crop is ready, face it and tap the plant button to harvest it. Harvests go into your inventory bag.',
  },
  {
    title: 'Buy and work the Farm Lot',
    body: 'Buy the lot from the mouse for 2,000 coins, then follow the garden sign. Tap an open tile to walk; drag to pan the farm view. The perimeter fence blocks movement out, so use the gate. Open the bag to choose an unlocked seed from your inventory. Growth rings show crop and tree progress, and READY marks produce you can harvest. Trees cost 500 coins each; farm crops need one watering, while orchard trees grow in three ten-minute stages and regrow fruit over time.',
  },
  {
    title: 'Sell at the market',
    body: 'Tap the market stall to sell harvested crops. Select the ones you want to sell, or sell everything at once. You earn coins.',
  },
  {
    title: 'Level up',
    body: 'Planting and harvesting earns experience. Higher levels unlock better crops: daisies and strawberries at level 2, sunflowers and cabbages at level 3, corn at 4, eggplant at 5, pumpkin at 7, watermelon at 9, and pineapple at 12.',
  },
  {
    title: 'Animal requests',
    body: 'The bunny wants carrots and the duck wants strawberries. Fill a request to earn coins and experience. Requests come back after a short wait.',
  },
  {
    title: 'Look after Cappy',
    body: 'Cappy gets hungry, dirty, tired, and sad over time. In the house, feed Cappy, let Cappy sleep, give a bath, or stroke Cappy for a cuddle.',
  },
  {
    title: 'Daily rewards',
    body: 'Collect the free winter gift once a day from the daily rewards button. Finish the daily tasks to earn gems: water plots twice, harvest one crop, and care for Cappy once. Spend gems on premium outfits in the garden shop and on fertilizer at the frog stall.',
  },
  {
    title: 'Friends and the guard dog',
    body: 'Add friends with their friend code to visit their gardens and send gifts. Your guard dog keeps the garden safe. The first feed each day is free, and later feeds cost 100 coins.',
  },
  {
    title: 'Saving your progress',
    body: 'Playing as a guest saves on this device. Sign in from the Play screen to back up your garden to your account and continue on another device.',
  },
  {
    title: 'Alerts',
    body: 'Turn on Alerts in Settings to be told when a crop is ripe or Cappy is hungry, even when the app is closed.',
  },
];

export type ButtonGuideEntry = {
  // Name as it appears on screen or in the accessibility label.
  name: string;
  where: 'Garden' | 'House' | 'Menu' | 'Farm';
  what: string;
  // Text that must appear in the screen source for this button. Checked by tests so the guide
  // cannot drift from the real buttons.
  sourceText: string;
};

export const BUTTON_GUIDE: readonly ButtonGuideEntry[] = [
  // Garden: controls along the bottom
  {
    name: 'Water',
    where: 'Garden',
    what: 'Waters the plot Cappy is facing. Crops need water to grow.',
    sourceText: 'Water the facing plot',
  },
  {
    name: 'Fertilizer',
    where: 'Garden',
    what: 'Uses the selected fertilizer on the plot Cappy is facing. Crops grow faster, but still need water.',
    sourceText: 'Use ${FERTILIZERS',
  },
  {
    name: 'Plant or harvest',
    where: 'Garden',
    what: 'Plants the selected seed on an empty plot, or harvests a ready crop.',
    sourceText: 'or harvest`',
  },
  {
    name: 'Inventory bag',
    where: 'Garden',
    what: 'Shows your seeds, harvested crops, farm-tree fruit, and fertilizer. Tap a seed to select it for planting.',
    sourceText: 'Open inventory',
  },
  {
    name: 'Cancel placement',
    where: 'Garden',
    what: 'Stops placing a soil tile or fence segment.',
    sourceText: 'Cancel item placement',
  },
  {
    name: 'Place soil or fence',
    where: 'Garden',
    what: 'Drops the soil tile or fence segment you are moving onto the chosen spot. The rotate button turns a fence.',
    sourceText: 'Place ${gardenPlacementMode',
  },
  // Garden: buildings and characters
  {
    name: 'Market stall',
    where: 'Garden',
    what: 'Tap the stall to sell harvested crops for coins.',
    sourceText: 'Open the market',
  },
  {
    name: 'Seed shop stall',
    where: 'Garden',
    what: 'Tap the stall to buy seeds, garden items, and fertilizer, and to browse Cappy’s wardrobe.',
    sourceText: 'Open the seed shop',
  },
  {
    name: 'Animal requests',
    where: 'Garden',
    what: 'Opens the bunny and duck requests. Tap an animal to see what it wants.',
    sourceText: 'Open animal requests',
  },
  {
    name: 'Daily rewards',
    where: 'Garden',
    what: 'Shows the free winter gift and daily tasks. Claim the gift once a day.',
    sourceText: 'Open daily rewards',
  },
  {
    name: 'Guard dog',
    where: 'Garden',
    what: 'Feeds the guard dog so it stays awake. The first feed each day is free; later feeds cost 100 coins.',
    sourceText: 'Feed guard dog',
  },
  {
    name: 'Mailbox',
    where: 'Garden',
    what: 'Shows gifts from friends. A filled mailbox means gifts are waiting.',
    sourceText: 'Open mailbox',
  },
  {
    name: 'Friends',
    where: 'Garden',
    what: 'Add friends, visit their gardens, collect their crops, and send gifts.',
    sourceText: 'Open Friends',
  },
  {
    name: 'Settings',
    where: 'Garden',
    what: 'Music, sound, snow, Christmas farm decorations, volume, alerts, account, this guide, and Reset Save.',
    sourceText: 'Open settings',
  },
  {
    name: 'Farm Lot vendor',
    where: 'Garden',
    what: 'Talk to the mouse to view the deed. The lot costs 2,000 coins.',
    sourceText: 'Talk to the mouse about buying the farm lot',
  },
  {
    name: 'Farm entrance',
    where: 'Garden',
    what: 'After buying the lot, tap the farm arrow and Cappy will walk to the entrance.',
    sourceText: 'Visit the farm lot',
  },
  {
    name: 'House door',
    where: 'Garden',
    what: 'Walks Cappy into the house.',
    sourceText: 'Walk Cappy into the house',
  },
  {
    name: 'Close panel',
    where: 'Garden',
    what: 'Closes the open panel and returns to the garden.',
    sourceText: 'Close panel',
  },
  // House
  {
    name: 'Exit house',
    where: 'House',
    what: 'Leaves the house and returns to the garden.',
    sourceText: 'Exit the house and return to the garden',
  },
  {
    name: 'Decorate',
    where: 'House',
    what: 'Opens the decoration menu. Pick a spot such as wallpaper, floor, or rug, then buy or place an item.',
    sourceText: 'Decorate the house',
  },
  {
    name: 'Wardrobe',
    where: 'House',
    what: 'Dress Cappy in outfits you own. Wear or remove an outfit from the list.',
    sourceText: 'Open Cappy’s wardrobe',
  },
  {
    name: 'Bed',
    where: 'House',
    what: 'Tap to let Cappy sleep and restore energy. Tap again to wake Cappy.',
    sourceText: 'Tap the bed to let Cappy sleep',
  },
  {
    name: 'Bathtub',
    where: 'House',
    what: 'Tap to start a bath. Drag the soap over Cappy to make bubbles.',
    sourceText: 'Tap the bathtub to start a bath',
  },
  {
    name: 'Cuddle',
    where: 'House',
    what: 'Stroke Cappy to cheer Cappy up.',
    sourceText: 'Stroke Cappy for a cuddle',
  },
  {
    name: 'Feed Cappy',
    where: 'House',
    what: 'Feed Cappy one of your harvested crops to fill hunger.',
    sourceText: 'Feed Cappy one',
  },
  // Farm Lot
  {
    name: 'Farm seed inventory',
    where: 'Farm',
    what: 'Open the bag to choose an unlocked seed you have in your inventory for farm planting.',
    sourceText: 'Open seed inventory',
  },
  {
    name: 'Farm build controls',
    where: 'Farm',
    what: 'Choose a tool, select a tile or drag an area, then confirm or cancel the build.',
    sourceText: 'Confirm farm build',
  },
  {
    name: 'Farm exit sign',
    where: 'Farm',
    what: 'Tap the arrow by the gate to return to Capybara’s Garden.',
    sourceText: 'Follow the farm sign back to Capybara',
  },
  {
    name: 'Christmas farm decorations',
    where: 'Farm',
    what: 'Toggle seasonal decorations and snow. Snow appears December 1 through January 6.',
    sourceText: 'Turn Christmas farm decorations off',
  },
  // Menu
  {
    name: 'Play',
    where: 'Menu',
    what: 'Opens the Welcome screen to sign in, create an account, or continue as a guest.',
    sourceText: "'play'",
  },
  {
    name: 'Settings',
    where: 'Menu',
    what: 'Music, sound, snow, alerts, and this guide.',
    sourceText: "'settings'",
  },
  {
    name: 'About',
    where: 'Menu',
    what: 'A short description of the game.',
    sourceText: "'about'",
  },
  {
    name: 'Quit',
    where: 'Menu',
    what: 'Closes the app.',
    sourceText: "'quit'",
  },
];
