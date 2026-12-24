Capybara's Garden assets (PNG + SVG). Use normal smooth scaling.
characters: capybara_walk_1-4 face left (flip for right); front_ = walking down; back_ = walking up.
tiles: square, place edge to edge. pond_edge_* and pond_corner_* surround water tiles.
growth: <crop>_1 sprout, _2 young, _3 ripe. Draw over a soil tile.
ui: buttons, HUD and pop-up pieces. Add changing numbers and labels in your app.
Rotated pond tiles are PNG only.
wardrobe/body and wardrobe/<item>/ contain aligned sprites for each pose. Draw the body
first, then equipped items in body, neck, face, head order, flipping every layer together
for right-facing side poses. wardrobe/icons/ and wardrobe/outfits.json provide shop art
and item prices.
