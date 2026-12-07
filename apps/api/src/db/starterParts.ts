/**
 * Common parts every new garage starts with (qty 0, price 0).
 * Aliases are the words mechanics actually say, so voice commands match them.
 * The garage fills in its own prices the first time it uses each part.
 */
export const STARTER_PARTS: { name: string; aliases: string[] }[] = [
  { name: 'Engine Oil', aliases: ['oil', 'engine oil', 'tel', 'mobil', 'oil dabba'] },
  { name: 'Oil Filter', aliases: ['oil filter', 'filter'] },
  { name: 'Air Filter', aliases: ['air filter', 'hawa filter'] },
  { name: 'Spark Plug', aliases: ['plug', 'spark plug', 'plug badla'] },
  { name: 'Brake Shoe', aliases: ['brake shoe', 'shoe', 'brake ka shoe'] },
  { name: 'Brake Pad', aliases: ['brake pad', 'pad', 'patti', 'brake patti'] },
  { name: 'Brake Cable', aliases: ['brake cable', 'brake wire'] },
  { name: 'Clutch Cable', aliases: ['clutch cable', 'clutch wire'] },
  { name: 'Accelerator Cable', aliases: ['accelerator cable', 'race cable', 'race wire'] },
  { name: 'Clutch Plate', aliases: ['clutch plate', 'plate'] },
  { name: 'Chain Sprocket Kit', aliases: ['chain set', 'chain sprocket', 'chain kit', 'chain'] },
  { name: 'Battery', aliases: ['battery', 'betri'] },
  { name: 'Tyre', aliases: ['tyre', 'tire', 'tayar'] },
  { name: 'Tube', aliases: ['tube', 'tyub'] },
  { name: 'Puncture Repair', aliases: ['puncture', 'panchar'] },
  { name: 'Headlight Bulb', aliases: ['headlight bulb', 'bulb', 'light bulb'] },
  { name: 'Indicator', aliases: ['indicator', 'side light'] },
  { name: 'Horn', aliases: ['horn', 'bhopu'] },
  { name: 'Coolant', aliases: ['coolant', 'radiator water', 'radiator paani'] },
  { name: 'Gear Oil', aliases: ['gear oil', 'gear box oil'] },
  { name: 'Brake Oil', aliases: ['brake oil', 'brake fluid', 'dot 4'] },
  { name: 'Wiper Blade', aliases: ['wiper', 'wiper blade'] },
  { name: 'Fuse', aliases: ['fuse', 'fuj'] },
  { name: 'Grease', aliases: ['grease', 'greasing'] },
];
